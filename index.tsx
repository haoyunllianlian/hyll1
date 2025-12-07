import React, { useState, useMemo, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera, Text, Float, Stars } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette, Noise } from "@react-three/postprocessing";

// --- Types & Constants ---
type Mode = "assemble" | "disperse" | "rotate";

const PALETTE = {
  pink: new THREE.Color("#FF007F"), // Deep Neon Pink
  lightPink: new THREE.Color("#FF69B4"), // Hot Pink
  white: new THREE.Color("#FFFFFF"),
  green: new THREE.Color("#00FF00"), // Neon Green
  yellow: new THREE.Color("#FFD700"), // Gold
};

const PARTICLE_COUNT = 12000; // Increased for higher fidelity

// --- Helper Math ---
const randomInSphere = (radius: number, center: THREE.Vector3) => {
  const u = Math.random();
  const v = Math.random();
  const theta = 2 * Math.PI * u;
  const phi = Math.acos(2 * v - 1);
  const r = Math.cbrt(Math.random()) * radius;
  const sinPhi = Math.sin(phi);
  const x = r * sinPhi * Math.cos(theta);
  const y = r * sinPhi * Math.sin(theta);
  const z = r * Math.cos(phi);
  return new THREE.Vector3(x, y, z).add(center);
};

const randomOnTorus = (radius: number, tube: number, center: THREE.Vector3) => {
  const u = Math.random() * Math.PI * 2;
  const v = Math.random() * Math.PI * 2;
  const x = (radius + tube * Math.cos(v)) * Math.cos(u);
  const y = tube * Math.sin(v); 
  const z = (radius + tube * Math.cos(v)) * Math.sin(u);
  
  const vec = new THREE.Vector3(x, y, z);
  vec.applyAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 8); 
  return vec.add(center);
};

// --- Geometry Generation (SuLong Shape) ---
const generateSuLongParticles = (count: number) => {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const targetPositions = new Float32Array(count * 3);
  const originalColors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const seed = Math.random();
    let pos = new THREE.Vector3();
    let col = PALETTE.pink;

    if (seed < 0.40) {
      // Body 
      pos = randomInSphere(1.4, new THREE.Vector3(0, -0.8, 0));
      col = Math.random() > 0.5 ? PALETTE.pink : PALETTE.lightPink;
    } else if (seed < 0.60) {
      // Head
      pos = randomInSphere(1.1, new THREE.Vector3(0, 1.2, 0.2));
    } else if (seed < 0.70) {
      // Tail
      const t = Math.random();
      const tailX = 0;
      const tailY = -1.5 + t * 0.5;
      const tailZ = -1.2 - t * 1.5;
      pos = randomInSphere(0.6 - t * 0.3, new THREE.Vector3(tailX, tailY, tailZ));
    } else if (seed < 0.82) {
      // Wreath
      pos = randomOnTorus(1.0, 0.2, new THREE.Vector3(0, 0.5, 0.2));
      col = Math.random() > 0.7 ? PALETTE.yellow : PALETTE.green;
    } else {
      // Limbs 
      const limb = Math.random();
      if (limb < 0.25) pos = randomInSphere(0.5, new THREE.Vector3(-1.0, -1.8, 0.8)); // L Foot
      else if (limb < 0.5) pos = randomInSphere(0.5, new THREE.Vector3(1.0, -1.8, 0.8)); // R Foot
      else if (limb < 0.75) pos = randomInSphere(0.35, new THREE.Vector3(-1.1, -0.2, 0.7)); // L Hand
      else pos = randomInSphere(0.35, new THREE.Vector3(1.1, -0.2, 0.7)); // R Hand
    }

    targetPositions[i * 3] = pos.x;
    targetPositions[i * 3 + 1] = pos.y;
    targetPositions[i * 3 + 2] = pos.z;

    // Initial random positions for explosion effect
    const startPos = randomInSphere(20, new THREE.Vector3(0, 0, 0));
    positions[i * 3] = startPos.x;
    positions[i * 3 + 1] = startPos.y;
    positions[i * 3 + 2] = startPos.z;

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    
    originalColors[i * 3] = col.r;
    originalColors[i * 3 + 1] = col.g;
    originalColors[i * 3 + 2] = col.b;
  }

  return { positions, colors, targetPositions, originalColors };
};

// --- Sub-Components ---

const ImageCarousel = ({ visible }: { visible: boolean }) => {
  const group = useRef<THREE.Group>(null);
  const radius = 4.0;
  const count = 7;

  useFrame((state, delta) => {
    if (!group.current) return;
    if (visible) {
      group.current.rotation.y += delta * 0.2;
      group.current.scale.lerp(new THREE.Vector3(1, 1, 1), delta * 2);
    } else {
      group.current.scale.lerp(new THREE.Vector3(0, 0, 0), delta * 4);
    }
  });

  const images = useMemo(() => {
    return new Array(count).fill(0).map((_, i) => {
      const angle = (i / count) * Math.PI * 2;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      return { position: [x, 0, z] as [number, number, number], rotation: [0, angle, 0] as [number, number, number], id: i };
    });
  }, []);

  return (
    <group ref={group} scale={[0,0,0]}>
      {images.map((img) => (
        <group key={img.id} position={img.position} rotation={img.rotation}>
          <Float speed={2} rotationIntensity={0.2} floatIntensity={0.5}>
            <mesh position={[0, 0, -0.05]}>
              <planeGeometry args={[1.6, 2.1]} />
              <meshBasicMaterial color="#FF007F" wireframe />
            </mesh>
            <mesh>
              <planeGeometry args={[1.5, 2]} />
              <meshBasicMaterial color="black" side={THREE.DoubleSide} transparent opacity={0.6} />
            </mesh>
            <Text 
                position={[0,0,0.1]} 
                fontSize={0.2} 
                color="#FFFFFF" 
                anchorX="center" 
                anchorY="middle"
            >
              IMG {img.id + 1}
            </Text>
          </Float>
        </group>
      ))}
    </group>
  );
};

const SuLongParticles = ({ mode }: { mode: Mode }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const { positions, colors, targetPositions, originalColors } = useMemo(() => generateSuLongParticles(PARTICLE_COUNT), []);
  const velocities = useMemo(() => new Float32Array(PARTICLE_COUNT * 3), []);

  useFrame((state, delta) => {
    if (!pointsRef.current) return;

    const geometry = pointsRef.current.geometry;
    const posAttr = geometry.attributes.position as THREE.BufferAttribute;
    const colAttr = geometry.attributes.color as THREE.BufferAttribute;
    const time = state.clock.getElapsedTime();

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const ix = i * 3;
      const iy = i * 3 + 1;
      const iz = i * 3 + 2;

      let tx = targetPositions[ix];
      let ty = targetPositions[iy];
      let tz = targetPositions[iz];

      const cx = posAttr.array[ix];
      const cy = posAttr.array[iy];
      const cz = posAttr.array[iz];

      if (mode === "assemble" || mode === "rotate") {
        const dx = tx - cx;
        const dy = ty - cy;
        const dz = tz - cz;
        
        // Tighter flocking in assemble
        const force = mode === "rotate" ? 3.0 : 4.5; 
        
        velocities[ix] += dx * force * delta;
        velocities[iy] += dy * force * delta;
        velocities[iz] += dz * force * delta;

        // Friction
        velocities[ix] *= 0.90;
        velocities[iy] *= 0.90;
        velocities[iz] *= 0.90;

        posAttr.array[ix] += velocities[ix] * delta;
        posAttr.array[iy] += velocities[iy] * delta;
        posAttr.array[iz] += velocities[iz] * delta;

        // Reset color to original
        colAttr.array[ix] = THREE.MathUtils.lerp(colAttr.array[ix], originalColors[ix], 0.1);
        colAttr.array[iy] = THREE.MathUtils.lerp(colAttr.array[iy], originalColors[iy], 0.1);
        colAttr.array[iz] = THREE.MathUtils.lerp(colAttr.array[iz], originalColors[iz], 0.1);

      } else if (mode === "disperse") {
        // Chaos / Explosion logic
        const noiseScale = 0.5;
        const noiseX = Math.sin(time * 2 + cx * noiseScale) * 5;
        const noiseY = Math.cos(time * 3 + cy * noiseScale) * 5;
        const noiseZ = Math.sin(time * 4 + cz * noiseScale) * 5;
        
        const dist = Math.sqrt(cx*cx + cy*cy + cz*cz) + 0.01;
        const pushForce = 25.0 / (dist * dist); // Explosive center

        velocities[ix] += (cx * pushForce + noiseX) * delta;
        velocities[iy] += (cy * pushForce + noiseY) * delta;
        velocities[iz] += (cz * pushForce + noiseZ) * delta;

        velocities[ix] *= 0.92;
        velocities[iy] *= 0.92;
        velocities[iz] *= 0.92;

        posAttr.array[ix] += velocities[ix] * delta;
        posAttr.array[iy] += velocities[iy] * delta;
        posAttr.array[iz] += velocities[iz] * delta;
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  });

  const groupRef = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    if (groupRef.current) {
      // Gentle floating rotation in all modes, faster in rotate
      if (mode === "rotate") {
        groupRef.current.rotation.y += delta * 0.5;
      } else {
        groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, 0, delta * 2);
      }
    }
  });

  return (
    <group ref={groupRef}>
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={PARTICLE_COUNT} array={positions} itemSize={3} />
          <bufferAttribute attach="attributes-color" count={PARTICLE_COUNT} array={colors} itemSize={3} />
        </bufferGeometry>
        {/* Cinematic additive blending for glow */}
        <pointsMaterial 
          size={0.06} 
          vertexColors 
          transparent 
          opacity={0.9} 
          sizeAttenuation 
          blending={THREE.AdditiveBlending} 
          depthWrite={false} 
        />
      </points>
      {/* Internal glow light */}
      <pointLight position={[0, 0, 0]} intensity={5} color="#FF007F" distance={5} />
    </group>
  );
};

const Scene = ({ mode }: { mode: Mode }) => {
  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 0, 8]} fov={50} />
      <OrbitControls enablePan={false} enableZoom={true} minDistance={5} maxDistance={15} autoRotate={mode === "rotate"} autoRotateSpeed={2.0} />
      
      <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
      
      <SuLongParticles mode={mode} />
      <ImageCarousel visible={mode === "rotate"} />

      {/* Cinematic Lighting */}
      <ambientLight intensity={0.2} color="#220011" />
      <directionalLight position={[10, 10, 5]} intensity={1} color="#FF007F" />
      <spotLight position={[-10, 10, 5]} intensity={5} color="#00FFFF" penumbra={1} />

      <EffectComposer enableNormalPass={false}>
        <Bloom luminanceThreshold={0.2} mipmapBlur intensity={1.5} radius={0.6} />
        <Noise opacity={0.05} />
        <Vignette eskil={false} offset={0.1} darkness={1.1} />
      </EffectComposer>
    </>
  );
};

// --- Main App Component ---

const App = () => {
  const [mode, setMode] = useState<Mode>("assemble");

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* HUD / Gesture Controls */}
      <div className="absolute top-0 left-0 w-full p-8 z-10 flex justify-between items-start pointer-events-none">
        <div>
          <h1 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-purple-500 drop-shadow-[0_0_10px_rgba(255,0,127,0.8)] tracking-tighter" style={{ fontFamily: 'Impact, sans-serif' }}>
            SULONG
          </h1>
          <p className="text-pink-400 text-sm font-bold mt-1 tracking-widest opacity-80">INTERACTIVE ROWANTIC</p>
        </div>
        
        <div className="flex flex-col gap-4 pointer-events-auto">
          <button 
            onClick={() => setMode("assemble")}
            className={`group flex items-center gap-4 px-6 py-3 rounded-xl border border-pink-500/50 backdrop-blur-md transition-all duration-300 ${mode === 'assemble' ? 'bg-pink-500/20 shadow-[0_0_20px_rgba(255,0,127,0.5)]' : 'bg-black/40 hover:bg-pink-900/30'}`}
          >
            <span className="text-2xl group-hover:scale-110 transition-transform">✊</span>
            <div className="text-left">
              <div className="text-pink-300 text-xs font-bold uppercase tracking-wider">Grasp</div>
              <div className="text-white/60 text-[10px]">Assemble Form</div>
            </div>
          </button>

          <button 
            onClick={() => setMode("disperse")}
            className={`group flex items-center gap-4 px-6 py-3 rounded-xl border border-pink-500/50 backdrop-blur-md transition-all duration-300 ${mode === 'disperse' ? 'bg-pink-500/20 shadow-[0_0_20px_rgba(255,0,127,0.5)]' : 'bg-black/40 hover:bg-pink-900/30'}`}
          >
            <span className="text-2xl group-hover:scale-110 transition-transform">🖐️</span>
            <div className="text-left">
              <div className="text-pink-300 text-xs font-bold uppercase tracking-wider">Open Palm</div>
              <div className="text-white/60 text-[10px]">Disperse Particles</div>
            </div>
          </button>

          <button 
            onClick={() => setMode("rotate")}
            className={`group flex items-center gap-4 px-6 py-3 rounded-xl border border-pink-500/50 backdrop-blur-md transition-all duration-300 ${mode === 'rotate' ? 'bg-pink-500/20 shadow-[0_0_20px_rgba(255,0,127,0.5)]' : 'bg-black/40 hover:bg-pink-900/30'}`}
          >
            <span className="text-2xl group-hover:scale-110 transition-transform">🔄</span>
            <div className="text-left">
              <div className="text-pink-300 text-xs font-bold uppercase tracking-wider">Rotate</div>
              <div className="text-white/60 text-[10px]">View Memories</div>
            </div>
          </button>
        </div>
      </div>

      <div className="absolute bottom-10 w-full text-center z-10 pointer-events-none">
        <p className="text-pink-500/50 text-xs font-bold tracking-[0.5em] uppercase">
          Procedural Particle System • {mode.toUpperCase()} MODE
        </p>
      </div>

      <Canvas dpr={[1, 2]} gl={{ antialias: false, toneMapping: THREE.ReinhardToneMapping, toneMappingExposure: 1.5 }}>
        <color attach="background" args={["#000000"]} />
        <Scene mode={mode} />
      </Canvas>
    </div>
  );
};

const root = createRoot(document.getElementById("root")!);
root.render(<App />);