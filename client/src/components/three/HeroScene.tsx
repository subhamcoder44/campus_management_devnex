import { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Points, PointMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { cn } from '@/lib/cn';

const PARTICLE_COUNT = 800;

/**
 * Outer cyan wireframe icosahedron and smaller inner indigo icosahedron
 * rotating in opposite directions.
 */
function RotatingIcosahedron() {
  const outerRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);

  useFrame((_state, delta) => {
    if (outerRef.current) {
      outerRef.current.rotation.x += delta * 0.14;
      outerRef.current.rotation.y += delta * 0.22;
    }
    if (innerRef.current) {
      innerRef.current.rotation.x -= delta * 0.18;
      innerRef.current.rotation.y -= delta * 0.26;
    }
  });

  return (
    <group>
      <mesh ref={outerRef}>
        <icosahedronGeometry args={[1.9, 1]} />
        <meshBasicMaterial color="#4fc3f2" wireframe transparent opacity={0.75} />
      </mesh>
      <mesh ref={innerRef}>
        <icosahedronGeometry args={[1.15, 0]} />
        <meshBasicMaterial color="#4b49d9" wireframe transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

/**
 * 800 floating cyan particles drifting gently in 3D space.
 */
function FloatingParticles() {
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const coords = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      coords[i3] = (Math.random() - 0.5) * 20;
      coords[i3 + 1] = (Math.random() - 0.5) * 14;
      coords[i3 + 2] = (Math.random() - 0.5) * 14;
    }
    return coords;
  }, []);

  useFrame((_state, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.025;
    }
  });

  return (
    <Points ref={pointsRef} positions={positions} stride={3} frustumCulled={false}>
      <PointMaterial
        transparent
        color="#4fc3f2"
        size={0.045}
        sizeAttenuation
        depthWrite={false}
        opacity={0.75}
      />
    </Points>
  );
}

/**
 * Smoothly moves the camera toward the normalized mouse pointer position.
 */
function CameraRig() {
  useFrame((state) => {
    const targetX = state.pointer.x * 0.7;
    const targetY = state.pointer.y * 0.45;
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, targetX, 0.04);
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, targetY, 0.04);
    state.camera.lookAt(0, 0, 0);
  });

  return null;
}

export interface HeroSceneProps {
  className?: string;
}

/**
 * Full-screen fixed 3D Canvas positioned behind page content.
 * Wrapped in Suspense so UI rendering never blocks on Three.js setup.
 */
export function HeroScene({ className }: HeroSceneProps) {
  return (
    <div
      className={cn('fixed inset-0 -z-10 pointer-events-none', className)}
      aria-hidden="true"
    >
      <Suspense fallback={null}>
        <Canvas dpr={[1, 2]} camera={{ position: [0, 0, 6], fov: 60 }}>
          <color attach="background" args={['#000000']} />
          <RotatingIcosahedron />
          <FloatingParticles />
          <CameraRig />
        </Canvas>
      </Suspense>
    </div>
  );
}
