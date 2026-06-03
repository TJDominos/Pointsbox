import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export interface RewardData {
  id: number;
  type: string;
  name: string;
  color: number;
  points: string;
  texture: string;
  pos: [number, number, number];
  isPrize?: boolean;
  lidPivot?: any;
  bobOffset?: number;
}

interface ThreeSceneProps {
  onRewardReveal: (reward: RewardData) => void;
  onPointsPopup: (x: number, y: number, points: string, isPrize: boolean, pan: number) => void;
  boxesConfig: RewardData[];
}

export const ThreeScene: React.FC<ThreeSceneProps> = ({ onRewardReveal, onPointsPopup, boxesConfig }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ opened: false, startX: 0, startY: 0 });

  useEffect(() => {
    if (!mountRef.current || boxesConfig.length === 0) return;
    
    // reset opened state exactly when config arrives
    stateRef.current.opened = false;
    
    const container = mountRef.current;
    let width = container.clientWidth;
    let height = container.clientHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.z = 12;
    camera.position.y = 1;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.95);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(0, 5, 12);
    directionalLight.castShadow = true;
    scene.add(directionalLight);

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const boxes: THREE.Group[] = [];
    
    const createBoxTextureAndDataUrl = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Bright base yellow for Mario block (Linear Gradient)
        const gradient = ctx.createLinearGradient(0, 0, 0, 512);
        gradient.addColorStop(0, '#FFE845'); // brighter top
        gradient.addColorStop(1, '#FFC900'); // slightly darker bottom
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 512, 512);

        // Inner bevel top and left edges for 3D look
        ctx.fillStyle = '#FFF58C'; 
        ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(512,0); ctx.lineTo(512-24,24); ctx.lineTo(24,24); ctx.lineTo(24,512-24); ctx.lineTo(0,512); ctx.fill();

        // Shadow bottom and right edges
        ctx.fillStyle = '#D4A000';
        ctx.beginPath(); ctx.moveTo(512,512); ctx.lineTo(0,512); ctx.lineTo(24,512-24); ctx.lineTo(512-24,512-24); ctx.lineTo(512-24,24); ctx.lineTo(512,0); ctx.fill();

        // Four rivets (corner holes) - made dark yellow instead of black
        const drawRivet = (x: number, y: number) => {
          // outer highlight ring
          ctx.beginPath();
          ctx.arc(x, y, 20, 0, Math.PI * 2);
          ctx.fillStyle = '#FFF266'; 
          ctx.fill();

          // deep hole (using dark yellow bronzeish instead of black)
          ctx.beginPath();
          ctx.arc(x, y, 16, 0, Math.PI * 2);
          ctx.fillStyle = '#B37B00';
          ctx.fill();
        };

        const offset = 56;
        drawRivet(offset, offset);
        drawRivet(512 - offset, offset);
        drawRivet(offset, 512 - offset);
        drawRivet(512 - offset, 512 - offset);

        // Detailed 3D Question Mark
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 360px "Arial Black", "Impact", sans-serif';

        // 3D Extrusion using layered drawing (simulates 3D rendering)
        const extDepth = 15;
        const startY = 256 + 10;
        for (let i = extDepth; i >= 0; i--) {
            ctx.fillStyle = i > extDepth - 4 ? '#996300' : '#CC8A00'; // Darker for the deepest shadow
            ctx.fillText('?', 256 + i * 0.8, startY + i);
        }

        // Main white face of the question mark
        // Adding a subtle shadow inside for rounded/embossed appearance
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 2;
        
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('?', 256, startY);

        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
      }

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      
      const dataUrl = canvas.toDataURL('image/png');
      return { texture, dataUrl };
    };

    const { texture: generatedTexture, dataUrl: generatedDataUrl } = createBoxTextureAndDataUrl();

    boxesConfig.forEach(data => {
      const group = new THREE.Group();
      group.position.set(data.pos[0], data.pos[1], data.pos[2]);
      group.scale.set(0.49, 0.49, 0.49);
      
      // Override the network texture with our generated one for the UI modal 
      const boxData: RewardData = { ...data, texture: generatedDataUrl };
      group.userData = boxData;

      const baseGeo = new THREE.BoxGeometry(2, 2, 2);
      const baseMat = new THREE.MeshStandardMaterial({ map: generatedTexture, roughness: 0.3 });
      const base = new THREE.Mesh(baseGeo, baseMat);
      
      const lidGeo = new THREE.BoxGeometry(2.1, 0.15, 2.1);
      const lidMat = new THREE.MeshStandardMaterial({ map: generatedTexture, roughness: 0.3 });
      const lid = new THREE.Mesh(lidGeo, lidMat);
      
      lid.position.z = 1.05; 
      const lidPivotGroup = new THREE.Group();
      lidPivotGroup.position.set(0, 1, -1.05);
      lidPivotGroup.add(lid);
      
      group.add(base);
      group.add(lidPivotGroup);
      
      group.scale.set(0.85, 0.85, 0.85);

      group.userData.lidPivot = lidPivotGroup;
      group.userData.bobOffset = Math.random() * Math.PI * 2;
      
      scene.add(group);
      boxes.push(group);
    });

    const createParticleBurst = (pos: THREE.Vector3, color: number) => {
      const particleCount = 50;
      const geometry = new THREE.SphereGeometry(0.12, 8, 8);
      const material = new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 0.8, transparent: true });

      for (let i = 0; i < particleCount; i++) {
        const p = new THREE.Mesh(geometry, material.clone());
        p.position.copy(pos);
        p.position.y += 1;
        scene.add(p);

        const velocity = new THREE.Vector3(
          (Math.random() - 0.5) * 0.4,
          Math.random() * 0.5,
          (Math.random() - 0.5) * 0.4
        );

        const startTime = Date.now();
        const duration = 1200 + Math.random() * 800;

        const updateP = () => {
          const now = Date.now();
          const life = (now - startTime) / duration;
          if (life >= 1) {
            scene.remove(p);
            return;
          }

          p.position.add(velocity);
          velocity.y -= 0.012; 
          p.scale.setScalar(1 - life);
          (p.material as THREE.Material).opacity = 1 - life;

          requestAnimationFrame(updateP);
        };
        updateP();
      }
    };

    const openBox = (box: THREE.Group) => {
      if (stateRef.current.opened) return;
      stateRef.current.opened = true;
      
      const data = box.userData as RewardData;
      if (data.texture === 'opened') return; // custom logic to prevent reopening
      data.texture = 'opened';
      
      const lidPivot = data.lidPivot as THREE.Group;

      // dim other boxes
      boxes.forEach(b => {
        if (b !== box) {
          b.children.forEach(c => {
            const mesh = c as THREE.Mesh;
            if (mesh.material) {
              if (mesh.type === 'Group') {
                  mesh.children.forEach(inner => {
                      const innerMesh = inner as THREE.Mesh;
                      if(innerMesh.material) {
                          const mat = innerMesh.material as THREE.Material;
                          mat.transparent = true;
                          mat.opacity = 0.2;
                      }
                  });
              } else {
                  const mat = mesh.material as THREE.Material;
                  mat.transparent = true;
                  mat.opacity = 0.2;
              }
            }
          });
        }
      });

      const startTime = Date.now();
      const duration = 800;
      
      const animateLid = () => {
        const now = Date.now();
        const p = Math.min((now - startTime) / duration, 1);
        const ease = 1 - Math.pow(1 - p, 4); 
        
        lidPivot.rotation.x = -Math.PI * 0.8 * ease;

        if (p < 1) requestAnimationFrame(animateLid);
      };
      animateLid();

      if (data.isPrize) {
         createParticleBurst(box.position, data.color);
      }

      // Calc screen pos for popup
      setTimeout(() => {
        const vector = box.position.clone();
        vector.project(camera);
        // Map to standard screen coords (0 to 1 range across container)
        const xRaw = (vector.x * 0.5 + 0.5);
        const yRaw = (vector.y * -0.5 + 0.5);
        
        const panVal = Math.max(-1, Math.min(1, box.position.x / 4));
        onPointsPopup(xRaw, yRaw, data.isPrize ? data.points : 'Miss!', !!data.isPrize, panVal);
      }, 300);

      if (data.isPrize) {
        setTimeout(() => {
          onRewardReveal(data);
        }, 1500);
      }

      // Close Lid After Result is Displayed (around 2200ms)
      setTimeout(() => {
        const startCloseTime = Date.now();
        const startRotation = lidPivot.rotation.x;
        const animateLidClose = () => {
          const now = Date.now();
          const p = Math.min((now - startCloseTime) / 500, 1);
          const ease = p * (2 - p); // ease out
          lidPivot.rotation.x = startRotation * (1 - ease);
          if (p < 1) requestAnimationFrame(animateLidClose);
        };
        animateLidClose();
      }, 2200);
    };

    const targetCameraRef = { x: 0 };
    let isDragging = false;
    let previousX = 0;
    let touchStartX = 0;
    let touchStartY = 0;

    const onPointerDown = (event: PointerEvent | TouchEvent) => {
      if ((event as PointerEvent).pointerType === 'mouse' && (event as PointerEvent).button !== 0) return;
      if (stateRef.current.opened) return;
      
      isDragging = true;
      const clientX = 'touches' in event ? event.touches[0].clientX : (event as PointerEvent).clientX;
      const clientY = 'touches' in event ? event.touches[0].clientY : (event as PointerEvent).clientY;
      
      previousX = clientX;
      stateRef.current.startX = clientX;
      stateRef.current.startY = clientY;
      touchStartX = clientX;
      touchStartY = clientY;
      
      if ('pointerId' in event) {
        container.setPointerCapture((event as PointerEvent).pointerId);
      }
    };

    const onPointerMove = (event: PointerEvent | TouchEvent) => {
      if (!isDragging || stateRef.current.opened) return;
      const clientX = 'touches' in event ? event.touches[0].clientX : (event as PointerEvent).clientX;
      const deltaX = clientX - previousX;
      previousX = clientX;
      
      const sensitivity = 0.015;
      targetCameraRef.x -= deltaX * sensitivity;
      const limit = 4.5;
      targetCameraRef.x = Math.max(-limit, Math.min(limit, targetCameraRef.x));
    };

    const onPointerUp = (event: PointerEvent | TouchEvent) => {
      isDragging = false;
      if ('pointerId' in event && container.hasPointerCapture((event as PointerEvent).pointerId)) {
        container.releasePointerCapture((event as PointerEvent).pointerId);
      }
      if (stateRef.current.opened) return;

      const clientX = 'changedTouches' in event ? event.changedTouches[0].clientX : (event as PointerEvent).clientX;
      const clientY = 'changedTouches' in event ? event.changedTouches[0].clientY : (event as PointerEvent).clientY;

      const dx = clientX - touchStartX;
      const dy = clientY - touchStartY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 15) {
        // It was a tap, not a drag
        const rect = container.getBoundingClientRect();
        mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(boxes, true);

        if (intersects.length > 0) {
          let target: THREE.Object3D = intersects[0].object;
          while (target.parent && !target.userData.id) {
            target = target.parent;
          }
          if (target.userData.id) {
            openBox(target as THREE.Group);
          }
        }
      }
    };

    const onPointerCancel = (event: PointerEvent | TouchEvent) => {
      isDragging = false;
    };

    const onWindowResize = () => {
      width = container.clientWidth;
      height = container.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };

    const handleCustomCameraMove = ((event: CustomEvent) => {
       const dir = event.detail.direction;
       const limit = 4.5;
       if (dir === 'left') {
          targetCameraRef.x -= 3.0;
       } else if (dir === 'right') {
          targetCameraRef.x += 3.0;
       }
       targetCameraRef.x = Math.max(-limit, Math.min(limit, targetCameraRef.x));
    }) as EventListener;

    window.addEventListener('resize', onWindowResize);
    window.addEventListener('customMoveCamera', handleCustomCameraMove);
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerCancel);
    container.addEventListener('touchstart', onPointerDown, { passive: false });
    container.addEventListener('touchmove', onPointerMove, { passive: false });
    container.addEventListener('touchend', onPointerUp);
    container.addEventListener('touchcancel', onPointerCancel);

    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      
      const time = Date.now() * 0.002;
      
      // Smoothly interpolate camera position for panning
      camera.position.x += (targetCameraRef.x - camera.position.x) * 0.1;
      
      boxes.forEach((box) => {
        const openedLocal = box.userData.texture === 'opened';
        if (!stateRef.current.opened && !openedLocal) {
          box.position.y = Math.sin(time + box.userData.bobOffset) * 0.35;
          box.rotation.y = Math.sin(time * 0.6 + box.userData.bobOffset) * 0.15;
        }
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('customMoveCamera', handleCustomCameraMove);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerCancel);
      container.removeEventListener('touchstart', onPointerDown);
      container.removeEventListener('touchmove', onPointerMove);
      container.removeEventListener('touchend', onPointerUp);
      container.removeEventListener('touchcancel', onPointerCancel);
      cancelAnimationFrame(animationFrameId);
      container.removeChild(renderer.domElement);
    };
  }, [onRewardReveal, onPointsPopup, boxesConfig]);

  return <div ref={mountRef} id="three-container" className="absolute inset-0 z-0 touch-none" />;
};
