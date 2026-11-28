import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Points, PointMaterial, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Role } from '@/types';
import { SceneCanvas } from './SceneCanvas';

export interface LoginSceneProps {
  role: Role | null;
}

const ROLE_COLORS: Record<'IDLE' | Role, THREE.Color> = {
  IDLE: new THREE.Color('#4fc3f2'),
  STUDENT: new THREE.Color('#4fc3f2'),
  FACULTY: new THREE.Color('#4b49d9'),
  ADMIN: new THREE.Color('#7c8ff8'),
};

function LoginSceneContent({ role }: LoginSceneProps) {
  const isMobile = useIsMobile();
  const reducedMotion = useReducedMotion();

  const idleRef = useRef<THREE.Group>(null);
  const studentRef = useRef<THREE.Group>(null);
  const facultyRef = useRef<THREE.Group>(null);
  const adminRef = useRef<THREE.Group>(null);
  const adminRing1Ref = useRef<THREE.Mesh>(null);
  const adminRing2Ref = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Points>(null);
  const accentLightRef = useRef<THREE.PointLight>(null);

  const particleCount = isMobile ? 220 : 480;
  const particlePositions = useMemo(() => {
    const arr = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      arr[i3] = (Math.random() - 0.5) * 12;
      arr[i3 + 1] = (Math.random() - 0.5) * 9;
      arr[i3 + 2] = (Math.random() - 0.5) * 8;
    }
    return arr;
  }, [particleCount]);

  useFrame((state, delta) => {
    const scaleSpeed = reducedMotion ? 1 : Math.min(1, delta * 7);

    const groups: Array<{ ref: React.RefObject<THREE.Group>; active: boolean }> = [
      { ref: idleRef, active: role === null },
      { ref: studentRef, active: role === 'STUDENT' },
      { ref: facultyRef, active: role === 'FACULTY' },
      { ref: adminRef, active: role === 'ADMIN' },
    ];

    for (const item of groups) {
      const g = item.ref.current;
      if (!g) continue;
      const targetScale = item.active ? 1 : 0;
      const next = THREE.MathUtils.lerp(g.scale.x, targetScale, scaleSpeed);
      g.scale.setScalar(next);
      g.visible = next > 0.01;

      if (!reducedMotion && item.active) {
        g.rotation.y += delta * 0.32;
        g.rotation.x = Math.sin(state.clock.elapsedTime * 0.6) * 0.14;
      }
    }

    if (!reducedMotion && role === 'ADMIN') {
      if (adminRing1Ref.current) adminRing1Ref.current.rotation.z += delta * 0.7;
      if (adminRing2Ref.current) adminRing2Ref.current.rotation.x -= delta * 0.65;
    }

    if (!reducedMotion && particlesRef.current) {
      particlesRef.current.rotation.y += delta * 0.04;
    }

    // Lerp accent light color smoothly between roles
    if (accentLightRef.current) {
      const targetColor = ROLE_COLORS[role ?? 'IDLE'];
      accentLightRef.current.color.lerp(targetColor, scaleSpeed);
    }

    // Subtle mouse follow on camera
    if (!reducedMotion) {
      const targetX = state.pointer.x * 0.55;
      const targetY = state.pointer.y * 0.35;
      state.camera.position.x = THREE.MathUtils.lerp(
        state.camera.position.x,
        targetX,
        0.05
      );
      state.camera.position.y = THREE.MathUtils.lerp(
        state.camera.position.y,
        targetY,
        0.05
      );
      state.camera.lookAt(0, 0, 0);
    }
  });

  return (
    <>
      <color attach="background" args={['#000000']} />
      <ambientLight intensity={0.5} />
      <pointLight ref={accentLightRef} position={[4, 4, 5]} intensity={2.2} color="#4fc3f2" />
      <pointLight position={[-4, -3, 3]} intensity={1.2} color="#4b49d9" />

      {/* IDLE: Wireframe icosahedron */}
      <group ref={idleRef} scale={role === null ? 1 : 0}>
        <mesh>
          <icosahedronGeometry args={[1.55, 1]} />
          <meshBasicMaterial color="#4fc3f2" wireframe transparent opacity={0.85} />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[0.95, 0]} />
          <meshStandardMaterial
            color="#4b49d9"
            emissive="#4b49d9"
            emissiveIntensity={0.45}
            flatShading
          />
        </mesh>
      </group>

      {/* STUDENT: Floating stack of cyan books / academic cards */}
      <group ref={studentRef} scale={role === 'STUDENT' ? 1 : 0}>
        <RoundedBox
          args={[2.1, 0.3, 1.45]}
          radius={0.05}
          position={[0, -0.55, 0]}
          rotation={[0.08, -0.18, 0.04]}
        >
          <meshStandardMaterial
            color="#0e0f2e"
            emissive="#4fc3f2"
            emissiveIntensity={0.45}
            roughness={0.25}
            metalness={0.5}
          />
        </RoundedBox>
        <RoundedBox
          args={[1.95, 0.3, 1.35]}
          radius={0.05}
          position={[0.08, 0, 0.05]}
          rotation={[-0.04, 0.2, -0.05]}
        >
          <meshStandardMaterial
            color="#151745"
            emissive="#4fc3f2"
            emissiveIntensity={0.65}
            roughness={0.2}
            metalness={0.55}
          />
        </RoundedBox>
        <RoundedBox
          args={[1.75, 0.28, 1.2]}
          radius={0.05}
          position={[-0.06, 0.55, -0.04]}
          rotation={[0.06, -0.08, 0.08]}
        >
          <meshStandardMaterial
            color="#4fc3f2"
            emissive="#4fc3f2"
            emissiveIntensity={0.35}
            roughness={0.2}
            metalness={0.6}
          />
        </RoundedBox>
      </group>

      {/* FACULTY: Rotating indigo torus knot */}
      <group ref={facultyRef} scale={role === 'FACULTY' ? 1 : 0}>
        <mesh>
          <torusKnotGeometry args={[1.05, 0.32, 96, 16]} />
          <meshStandardMaterial
            color="#4b49d9"
            emissive="#4b49d9"
            emissiveIntensity={0.55}
            roughness={0.22}
            metalness={0.6}
          />
        </mesh>
        <mesh scale={1.06}>
          <torusKnotGeometry args={[1.05, 0.32, 64, 10]} />
          <meshBasicMaterial color="#4fc3f2" wireframe transparent opacity={0.25} />
        </mesh>
      </group>

      {/* ADMIN: Rotating cube + inner cube + orbiting cyan/indigo rings */}
      <group ref={adminRef} scale={role === 'ADMIN' ? 1 : 0}>
        <mesh>
          <boxGeometry args={[1.45, 1.45, 1.45]} />
          <meshBasicMaterial color="#4fc3f2" wireframe transparent opacity={0.85} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.85, 0.85, 0.85]} />
          <meshStandardMaterial
            color="#4b49d9"
            emissive="#4b49d9"
            emissiveIntensity={0.6}
            roughness={0.25}
            metalness={0.6}
          />
        </mesh>
        <mesh ref={adminRing1Ref} rotation={[Math.PI / 3, 0, 0]}>
          <torusGeometry args={[1.65, 0.045, 16, 72]} />
          <meshBasicMaterial color="#4fc3f2" transparent opacity={0.85} />
        </mesh>
        <mesh ref={adminRing2Ref} rotation={[0, Math.PI / 4, Math.PI / 3]}>
          <torusGeometry args={[1.9, 0.04, 16, 72]} />
          <meshBasicMaterial color="#4b49d9" transparent opacity={0.85} />
        </mesh>
      </group>

      {/* Ambient particles */}
      <Points
        ref={particlesRef}
        positions={particlePositions}
        stride={3}
        frustumCulled={false}
      >
        <PointMaterial
          transparent
          color="#4fc3f2"
          size={0.045}
          sizeAttenuation
          depthWrite={false}
          opacity={0.7}
        />
      </Points>
    </>
  );
}

/**
 * Interactive 3D role showcase canvas for the left half of the Login page.
 */
export function LoginScene({ role }: LoginSceneProps) {
  return (
    <SceneCanvas interactive camera={{ position: [0, 0, 5.4], fov: 50 }}>
      <LoginSceneContent role={role} />
    </SceneCanvas>
  );
}

export default LoginScene;
