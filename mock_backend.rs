use rand::Rng;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use chrono::{Utc, DateTime};

/// Admin Configuration Settings for the Reward System
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RewardConfig {
    /// 触发条件 1: 最大连败(net lost)次数触发保底机制（后续可扩展）
    pub max_consecutive_losses: u32,
    /// 触发条件 2: 必须游玩达到一定次数才能参与
    pub min_plays_required: u32,
    
    /// 后端配置 1: 每日发放prize box积分总数 （上限）
    pub daily_pool_points_limit: u32,
    /// 后端配置 2: 每日发放总次数（上限）
    pub daily_prize_count_limit: u32,
    
    /// 后端配置 3: 随机积分区间 min/max (整数)
    pub points_min: u32,
    pub points_max: u32,
}

impl Default for RewardConfig {
    fn default() -> Self {
        Self {
            max_consecutive_losses: 5,
            min_plays_required: 1,
            daily_pool_points_limit: 100_000,
            daily_prize_count_limit: 1000,
            points_min: 1000,
            points_max: 5000,
        }
    }
}

/// User State Tracking
#[derive(Debug, Clone)]
pub struct UserState {
    pub user_id: String,
    pub play_count: u32,
    pub consecutive_net_losses: u32,
}

/// Global Daily State Tracking
#[derive(Debug, Clone)]
pub struct DailyState {
    pub date: String, // String representation of current date e.g. "2023-10-25"
    pub total_points_distributed: u32,
    pub total_prizes_awarded: u32,
}

/// Represents a generated draw session. 
/// Because the frontend shows multiple boxes and the user only opens one,
/// we generate the exact layout ahead of time, OR we determine the win upon opening.
/// To support "有领取状态 (Claim Status)", we track the drawn session id.
#[derive(Debug, Clone)]
pub struct DrawSession {
    pub session_id: String,
    pub user_id: String,
    pub generated_prize_amount: u32, // The prize value inside the winning box
    pub winning_box_index: usize,    // Which box physically holds the prize
    pub is_claimed: bool,            // Have they claimed it?
    pub expires_at: DateTime<Utc>,
}

pub struct RewardService {
    config: Arc<Mutex<RewardConfig>>,
    users: Arc<Mutex<HashMap<String, UserState>>>,
    daily_state: Arc<Mutex<DailyState>>,
    active_sessions: Arc<Mutex<HashMap<String, DrawSession>>>,
}

impl RewardService {
    pub fn new() -> Self {
        Self {
            config: Arc::new(Mutex::new(RewardConfig::default())),
            users: Arc::new(Mutex::new(HashMap::new())),
            daily_state: Arc::new(Mutex::new(DailyState {
                date: Utc::now().format("%Y-%m-%d").to_string(),
                total_points_distributed: 0,
                total_prizes_awarded: 0,
            })),
            active_sessions: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    /// Admin Endpoint: Update config
    pub fn update_config(&self, new_config: RewardConfig) {
        let mut config = self.config.lock().unwrap();
        *config = new_config;
    }

    /// Endpoint: Init the game and request a box generation
    pub fn generate_boxes_for_user(&self, user_id: String) -> Result<DrawSession, String> {
        let config = self.config.lock().unwrap();
        let mut users = self.users.lock().unwrap();
        let mut daily_state = self.daily_state.lock().unwrap();

        let current_date = Utc::now().format("%Y-%m-%d").to_string();
        if daily_state.date != current_date {
            daily_state.date = current_date;
            daily_state.total_points_distributed = 0;
            daily_state.total_prizes_awarded = 0;
        }

        let user = users.entry(user_id.clone()).or_insert(UserState {
            user_id: user_id.clone(),
            play_count: 0,
            consecutive_net_losses: 0,
        });

        user.play_count += 1;

        // Condition Check: required play count
        if user.play_count < config.min_plays_required {
            return Err("Not enough plays to participate.".to_string());
        }

        // Determine if they actually win something today 
        // Checks daily limits
        let mut prize_points = 0;
        let mut is_winner = false;

        // Pity guaranteed trigger based on net losses
        let has_pity = user.consecutive_net_losses >= config.max_consecutive_losses;

        if daily_state.total_prizes_awarded < config.daily_prize_count_limit {
            let mut rng = rand::thread_rng();
            
            // Random chance (e.g. 30%), or guaranteed if pity is active
            if has_pity || rng.gen_bool(0.3) {
                let random_points = rng.gen_range(config.points_min..=config.points_max);
                
                if daily_state.total_points_distributed + random_points <= config.daily_pool_points_limit {
                    prize_points = random_points;
                    is_winner = true;
                }
            }
        }

        let mut rng = rand::thread_rng();
        let session_id = uuid::Uuid::new_v4().to_string();
        
        let session = DrawSession {
            session_id: session_id.clone(),
            user_id: user_id.clone(),
            generated_prize_amount: if is_winner { prize_points } else { 0 },
            winning_box_index: rng.gen_range(0..3), // Randomize which box has the prize (if any)
            is_claimed: false,
            expires_at: Utc::now() + chrono::Duration::minutes(5),
        };

        let mut sessions = self.active_sessions.lock().unwrap();
        sessions.insert(session_id.clone(), session.clone());

        Ok(session)
    }

    /// Endpoint: User opens a specific box
    pub fn open_box(&self, session_id: String, box_index: usize) -> Result<u32, String> {
        let mut sessions = self.active_sessions.lock().unwrap();
        let mut users = self.users.lock().unwrap();
        let mut daily_state = self.daily_state.lock().unwrap();

        let session = sessions.get_mut(&session_id).ok_or("Session not found")?;

        if session.is_claimed {
            return Err("Already claimed from this session".to_string());
        }

        if Utc::now() > session.expires_at {
            return Err("Session expired".to_string());
        }

        session.is_claimed = true; // Mark as resolved (win or miss)
        
        let mut user = users.get_mut(&session.user_id).unwrap();

        // Reveal the result
        if box_index == session.winning_box_index && session.generated_prize_amount > 0 {
            // They found it! Reset loss streak
            user.consecutive_net_losses = 0;
            daily_state.total_prizes_awarded += 1;
            daily_state.total_points_distributed += session.generated_prize_amount;
            
            Ok(session.generated_prize_amount)
        } else {
            // Missed! Increase loss streak
            user.consecutive_net_losses += 1;
            Ok(0) // 0 means empty box
        }
    }
}
