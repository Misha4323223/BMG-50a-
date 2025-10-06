import { useEffect, useRef, useState } from "react";
import * as THREE from 'three';
import { useIsMobile } from "@/hooks/use-mobile";

interface AIHologramFaceProps {
  isStreaming?: boolean;
  isListening?: boolean;
  isSpeaking?: boolean; // TTS speech animation
  chatType?: "general" | "private" | "design" | "wholesale";
}

interface ParticleData {
  position: THREE.Vector3;
  basePosition: THREE.Vector3;
  opacity: number;
  baseOpacity: number;
  size: number;
  flickerSpeed: number;
  interferencePhase: number;
  region: 'face' | 'eyes' | 'nose' | 'mouth' | 'brows';
  subRegion?: 'upper_lip' | 'lower_lip' | 'left_pupil' | 'right_pupil';
}

export default function AIHologramFace({ 
  isStreaming = false, 
  isListening = false,
  isSpeaking = false,
  chatType = "wholesale" 
}: AIHologramFaceProps) {
  const isMobile = useIsMobile();
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene>();
  const rendererRef = useRef<THREE.WebGLRenderer>();
  const cameraRef = useRef<THREE.PerspectiveCamera>();
  const particleSystemRef = useRef<THREE.Points>();
  const animationFrameRef = useRef<number>();
  const particleGeometryRef = useRef<THREE.BufferGeometry>();
  const particleMaterialRef = useRef<THREE.ShaderMaterial>();
  
  // Particle data for complex animations
  const particlesDataRef = useRef<ParticleData[]>([]);
  
  // State refs to avoid stale closure in animate loop
  const isStreamingRef = useRef(isStreaming);
  const isListeningRef = useRef(isListening);
  const isSpeakingRef = useRef(isSpeaking);
  
  // Animation timing
  const nextBlinkTimeRef = useRef(2 + Math.random() * 3);
  const interferenceTimeRef = useRef(0);
  
  const clockRef = useRef(new THREE.Clock());
  const [isInitialized, setIsInitialized] = useState(false);
  const resourcesRef = useRef<(THREE.BufferGeometry | THREE.Material | THREE.Texture)[]>([]);

  // Generate particle positions for a human face - Star Wars hologram style
  const generateFaceParticles = (): ParticleData[] => {
    const particles: ParticleData[] = [];
    
    // Face outline (oval)
    const facePoints = 60;
    for (let i = 0; i < facePoints; i++) {
      const angle = (i / facePoints) * Math.PI * 2;
      const x = Math.cos(angle) * 0.7 * (1 - Math.pow(Math.sin(angle), 2) * 0.3);
      const y = Math.sin(angle) * 0.9;
      const z = Math.random() * 0.05 - 0.025; // slight depth variation
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.6 + Math.random() * 0.4,
        baseOpacity: 0.6 + Math.random() * 0.4,
        size: 0.8 + Math.random() * 0.5,
        flickerSpeed: 0.5 + Math.random() * 1.5,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'face'
      });
    }
    
    // Left eye - Outer contour
    const leftEyeOuterPoints = 12;
    for (let i = 0; i < leftEyeOuterPoints; i++) {
      const angle = (i / leftEyeOuterPoints) * Math.PI * 2;
      const x = -0.25 + Math.cos(angle) * 0.08;
      const y = 0.15 + Math.sin(angle) * 0.05;
      const z = 0.3 + Math.random() * 0.01;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.35 + Math.random() * 0.15,
        baseOpacity: 0.35 + Math.random() * 0.15,
        size: 1.2 + Math.random() * 0.6,
        flickerSpeed: 1 + Math.random() * 2,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'eyes'
      });
    }
    
    // Left eye - Iris (middle ring)
    const leftEyeIrisPoints = 10;
    for (let i = 0; i < leftEyeIrisPoints; i++) {
      const angle = (i / leftEyeIrisPoints) * Math.PI * 2;
      const x = -0.25 + Math.cos(angle) * 0.05;
      const y = 0.15 + Math.sin(angle) * 0.03;
      const z = 0.31 + Math.random() * 0.01;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.5 + Math.random() * 0.2,
        baseOpacity: 0.5 + Math.random() * 0.2,
        size: 1.4 + Math.random() * 0.7,
        flickerSpeed: 1.2 + Math.random() * 2,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'eyes'
      });
    }
    
    // Left eye - Pupil (bright center)
    const leftEyePupilPoints = 6;
    for (let i = 0; i < leftEyePupilPoints; i++) {
      const angle = (i / leftEyePupilPoints) * Math.PI * 2;
      const x = -0.25 + Math.cos(angle) * 0.02;
      const y = 0.15 + Math.sin(angle) * 0.015;
      const z = 0.32 + Math.random() * 0.005;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.8 + Math.random() * 0.2,
        baseOpacity: 0.8 + Math.random() * 0.2,
        size: 1.8 + Math.random() * 0.8,
        flickerSpeed: 1.5 + Math.random() * 2.5,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'eyes',
        subRegion: 'left_pupil'
      });
    }
    
    // Left eye - Light reflection (highlight)
    const leftEyeHighlightPoints = 3;
    for (let i = 0; i < leftEyeHighlightPoints; i++) {
      const angle = Math.PI * 1.2 + i * 0.2; // Upper right area
      const x = -0.25 + Math.cos(angle) * 0.04;
      const y = 0.15 + Math.sin(angle) * 0.025;
      const z = 0.33 + Math.random() * 0.005;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.9 + Math.random() * 0.1,
        baseOpacity: 0.9 + Math.random() * 0.1,
        size: 2.0 + Math.random() * 1.0,
        flickerSpeed: 2.0 + Math.random() * 3.0,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'eyes'
      });
    }
    
    // Right eye - Outer contour
    const rightEyeOuterPoints = 12;
    for (let i = 0; i < rightEyeOuterPoints; i++) {
      const angle = (i / rightEyeOuterPoints) * Math.PI * 2;
      const x = 0.25 + Math.cos(angle) * 0.08;
      const y = 0.15 + Math.sin(angle) * 0.05;
      const z = 0.3 + Math.random() * 0.01;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.35 + Math.random() * 0.15,
        baseOpacity: 0.35 + Math.random() * 0.15,
        size: 1.2 + Math.random() * 0.6,
        flickerSpeed: 1 + Math.random() * 2,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'eyes'
      });
    }
    
    // Right eye - Iris (middle ring)
    const rightEyeIrisPoints = 10;
    for (let i = 0; i < rightEyeIrisPoints; i++) {
      const angle = (i / rightEyeIrisPoints) * Math.PI * 2;
      const x = 0.25 + Math.cos(angle) * 0.05;
      const y = 0.15 + Math.sin(angle) * 0.03;
      const z = 0.31 + Math.random() * 0.01;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.5 + Math.random() * 0.2,
        baseOpacity: 0.5 + Math.random() * 0.2,
        size: 1.4 + Math.random() * 0.7,
        flickerSpeed: 1.2 + Math.random() * 2,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'eyes'
      });
    }
    
    // Right eye - Pupil (bright center)
    const rightEyePupilPoints = 6;
    for (let i = 0; i < rightEyePupilPoints; i++) {
      const angle = (i / rightEyePupilPoints) * Math.PI * 2;
      const x = 0.25 + Math.cos(angle) * 0.02;
      const y = 0.15 + Math.sin(angle) * 0.015;
      const z = 0.32 + Math.random() * 0.005;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.8 + Math.random() * 0.2,
        baseOpacity: 0.8 + Math.random() * 0.2,
        size: 1.8 + Math.random() * 0.8,
        flickerSpeed: 1.5 + Math.random() * 2.5,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'eyes',
        subRegion: 'right_pupil'
      });
    }
    
    // Right eye - Light reflection (highlight)
    const rightEyeHighlightPoints = 3;
    for (let i = 0; i < rightEyeHighlightPoints; i++) {
      const angle = Math.PI * 1.8 + i * 0.2; // Upper left area
      const x = 0.25 + Math.cos(angle) * 0.04;
      const y = 0.15 + Math.sin(angle) * 0.025;
      const z = 0.33 + Math.random() * 0.005;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.9 + Math.random() * 0.1,
        baseOpacity: 0.9 + Math.random() * 0.1,
        size: 2.0 + Math.random() * 1.0,
        flickerSpeed: 2.0 + Math.random() * 3.0,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'eyes'
      });
    }
    
    // Nose - Center bridge
    const noseBridgePoints = 8;
    for (let i = 0; i < noseBridgePoints; i++) {
      const t = i / (noseBridgePoints - 1);
      const x = 0;
      const y = 0.1 - t * 0.35;
      // Nose tip protrudes more - increases z towards the bottom
      const z = 0.25 + t * t * 0.15;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.5 + Math.random() * 0.3,
        baseOpacity: 0.5 + Math.random() * 0.3,
        size: 0.9 + Math.random() * 0.5,
        flickerSpeed: 0.8 + Math.random() * 1.2,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'nose'
      });
    }
    
    // Nose - Left side
    const noseLeftPoints = 6;
    for (let i = 0; i < noseLeftPoints; i++) {
      const t = i / (noseLeftPoints - 1);
      // Width increases from narrow bridge to wider tip
      const widthFactor = 0.02 + t * t * 0.09; // Narrow at top, widest at bottom
      const x = -widthFactor;
      const y = 0.05 - t * 0.3;
      // Nose tip protrudes more
      const z = 0.24 + t * t * 0.14;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.45 + Math.random() * 0.25,
        baseOpacity: 0.45 + Math.random() * 0.25,
        size: 0.8 + Math.random() * 0.4,
        flickerSpeed: 0.8 + Math.random() * 1.2,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'nose'
      });
    }
    
    // Nose - Right side
    const noseRightPoints = 6;
    for (let i = 0; i < noseRightPoints; i++) {
      const t = i / (noseRightPoints - 1);
      // Width increases from narrow bridge to wider tip
      const widthFactor = 0.02 + t * t * 0.09; // Narrow at top, widest at bottom
      const x = widthFactor;
      const y = 0.05 - t * 0.3;
      // Nose tip protrudes more
      const z = 0.24 + t * t * 0.14;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.45 + Math.random() * 0.25,
        baseOpacity: 0.45 + Math.random() * 0.25,
        size: 0.8 + Math.random() * 0.4,
        flickerSpeed: 0.8 + Math.random() * 1.2,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'nose'
      });
    }
    
    // Nostrils - Left
    const leftNostrilPoints = 4;
    for (let i = 0; i < leftNostrilPoints; i++) {
      const angle = (i / leftNostrilPoints) * Math.PI;
      const x = -0.04 + Math.cos(angle) * 0.03;
      const y = -0.27 + Math.sin(angle) * 0.02;
      const z = 0.26 + Math.random() * 0.01;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.4 + Math.random() * 0.2,
        baseOpacity: 0.4 + Math.random() * 0.2,
        size: 0.7 + Math.random() * 0.4,
        flickerSpeed: 0.9 + Math.random() * 1.3,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'nose'
      });
    }
    
    // Nostrils - Right
    const rightNostrilPoints = 4;
    for (let i = 0; i < rightNostrilPoints; i++) {
      const angle = (i / rightNostrilPoints) * Math.PI;
      const x = 0.04 + Math.cos(angle) * 0.03;
      const y = -0.27 + Math.sin(angle) * 0.02;
      const z = 0.26 + Math.random() * 0.01;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.4 + Math.random() * 0.2,
        baseOpacity: 0.4 + Math.random() * 0.2,
        size: 0.7 + Math.random() * 0.4,
        flickerSpeed: 0.9 + Math.random() * 1.3,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'nose'
      });
    }
    
    // Mouth - Upper lip
    const upperLipPoints = 20;
    for (let i = 0; i < upperLipPoints; i++) {
      const t = (i / (upperLipPoints - 1) - 0.5) * 2; // -1 to 1
      const x = t * 0.15;
      const y = -0.43 + Math.abs(t) * 0.015; // slight curve upward
      const z = 0.22 + Math.random() * 0.02;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.35 + Math.random() * 0.2,
        baseOpacity: 0.35 + Math.random() * 0.2,
        size: 1.4 + Math.random() * 0.8,
        flickerSpeed: 1.2 + Math.random() * 1.8,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'mouth',
        subRegion: 'upper_lip'
      });
    }
    
    // Mouth - Lower lip
    const lowerLipPoints = 20;
    for (let i = 0; i < lowerLipPoints; i++) {
      const t = (i / (lowerLipPoints - 1) - 0.5) * 2; // -1 to 1
      const x = t * 0.15;
      const y = -0.47 - Math.abs(t) * 0.015; // slight curve downward
      const z = 0.21 + Math.random() * 0.02;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.35 + Math.random() * 0.2,
        baseOpacity: 0.35 + Math.random() * 0.2,
        size: 1.4 + Math.random() * 0.8,
        flickerSpeed: 1.2 + Math.random() * 1.8,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'mouth',
        subRegion: 'lower_lip'
      });
    }
    
    // Eyebrows
    // Left eyebrow
    const leftBrowPoints = 10;
    for (let i = 0; i < leftBrowPoints; i++) {
      const t = i / (leftBrowPoints - 1);
      const x = -0.35 + t * 0.2;
      const y = 0.3 + Math.sin(t * Math.PI) * 0.03;
      const z = 0.25 + Math.random() * 0.02;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.6 + Math.random() * 0.3,
        baseOpacity: 0.6 + Math.random() * 0.3,
        size: 0.8 + Math.random() * 0.5,
        flickerSpeed: 0.7 + Math.random() * 1.3,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'brows'
      });
    }
    
    // Right eyebrow
    const rightBrowPoints = 10;
    for (let i = 0; i < rightBrowPoints; i++) {
      const t = i / (rightBrowPoints - 1);
      const x = 0.15 + t * 0.2;
      const y = 0.3 + Math.sin(t * Math.PI) * 0.03;
      const z = 0.25 + Math.random() * 0.02;
      
      particles.push({
        position: new THREE.Vector3(x, y, z),
        basePosition: new THREE.Vector3(x, y, z),
        opacity: 0.6 + Math.random() * 0.3,
        baseOpacity: 0.6 + Math.random() * 0.3,
        size: 0.8 + Math.random() * 0.5,
        flickerSpeed: 0.7 + Math.random() * 1.3,
        interferencePhase: Math.random() * Math.PI * 2,
        region: 'brows'
      });
    }
    
    return particles;
  };

  // Update state refs when props change to fix stale closure in animate loop
  useEffect(() => {
    isStreamingRef.current = isStreaming;
    isListeningRef.current = isListening;
    isSpeakingRef.current = isSpeaking;
  }, [isStreaming, isListening, isSpeaking]);

  // Create Star Wars style hologram particle shader
  const createHologramParticleShader = () => {
    const vertexShader = `
      attribute float size;
      attribute float opacity;
      attribute float interferencePhase;
      
      uniform float time;
      uniform float globalInterference;
      
      varying float vOpacity;
      varying float vInterference;
      
      void main() {
        vOpacity = opacity;
        vInterference = sin(time * 3.0 + interferencePhase) * 0.5 + 0.5;
        
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        
        // Particle size with distance attenuation - smaller for more particles
        gl_PointSize = size * (30.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;
    
    const fragmentShader = `
      uniform float time;
      uniform float globalInterference;
      
      varying float vOpacity;
      varying float vInterference;
      
      void main() {
        // Create circular particle
        vec2 center = gl_PointCoord - 0.5;
        float dist = length(center);
        
        if (dist > 0.5) discard;
        
        // Blue hologram color with glow
        vec3 color = vec3(0.0, 0.7, 1.0); // Bright blue
        
        // Add interference effects
        float interference = globalInterference * vInterference;
        color *= (0.6 + interference * 0.4);
        
        // Soft edge with glow
        float alpha = (1.0 - dist * 2.0) * vOpacity;
        alpha *= (0.7 + interference * 0.3);
        
        // Random flicker effect
        float flicker = sin(time * 8.0 + gl_FragCoord.x * 0.01 + gl_FragCoord.y * 0.01) * 0.1 + 0.9;
        alpha *= flicker;
        
        gl_FragColor = vec4(color, alpha);
      }
    `;
    
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        time: { value: 0.0 },
        globalInterference: { value: 0.5 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    
    resourcesRef.current.push(material);
    return material;
  };

  // Initialize the particle system scene
  useEffect(() => {
    if (!mountRef.current || isInitialized) return;

    try {
      // Scene setup
      const scene = new THREE.Scene();
      sceneRef.current = scene;

      // Camera positioning - centered on the entire face
      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
      camera.position.set(0, 0, 2.2);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      // Renderer setup
      const renderer = new THREE.WebGLRenderer({ 
        antialias: true, 
        alpha: true,
        powerPreference: "high-performance"
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      rendererRef.current = renderer;

      // Generate face particles
      const particlesData = generateFaceParticles();
      particlesDataRef.current = particlesData;
      
      // Create particle geometry
      const particleGeometry = new THREE.BufferGeometry();
      const positions = new Float32Array(particlesData.length * 3);
      const sizes = new Float32Array(particlesData.length);
      const opacities = new Float32Array(particlesData.length);
      const interferencePhases = new Float32Array(particlesData.length);
      
      particlesData.forEach((particle, i) => {
        positions[i * 3] = particle.position.x;
        positions[i * 3 + 1] = particle.position.y;
        positions[i * 3 + 2] = particle.position.z;
        sizes[i] = particle.size;
        opacities[i] = particle.opacity;
        interferencePhases[i] = particle.interferencePhase;
      });
      
      particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      particleGeometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
      particleGeometry.setAttribute('opacity', new THREE.BufferAttribute(opacities, 1));
      particleGeometry.setAttribute('interferencePhase', new THREE.BufferAttribute(interferencePhases, 1));
      
      particleGeometryRef.current = particleGeometry;
      resourcesRef.current.push(particleGeometry);

      // Create particle material
      const particleMaterial = createHologramParticleShader();
      particleMaterialRef.current = particleMaterial;

      // Create particle system
      const particleSystem = new THREE.Points(particleGeometry, particleMaterial);
      particleSystemRef.current = particleSystem;
      scene.add(particleSystem);

      // Minimal lighting for hologram effect
      const ambientLight = new THREE.AmbientLight(0x002244, 0.1);
      scene.add(ambientLight);

      // Make canvas transparent to show background and fill container
      renderer.domElement.style.background = 'transparent';
      renderer.domElement.style.pointerEvents = 'none';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      
      mountRef.current.appendChild(renderer.domElement);
      setIsInitialized(true);

      // Star Wars hologram animation loop
      const animate = () => {
        if (!renderer || !scene || !camera) return;

        animationFrameRef.current = requestAnimationFrame(animate);

        const time = clockRef.current.getElapsedTime();
        
        // Update particle shader uniforms
        if (particleMaterialRef.current) {
          particleMaterialRef.current.uniforms.time.value = time;
          
          // Global interference based on state
          let interferenceLevel = 0.3;
          if (isStreamingRef.current || isSpeakingRef.current) {
            interferenceLevel = 0.7; // More interference when talking or speaking TTS
          } else if (isListeningRef.current) {
            interferenceLevel = 0.5; // Medium interference when listening
          }
          
          // Add random hologram disruption
          interferenceLevel += Math.sin(time * 2.3) * 0.2;
          particleMaterialRef.current.uniforms.globalInterference.value = interferenceLevel;
        }
        
        // Update particle positions and properties for animations
        if (particleGeometryRef.current && particlesDataRef.current.length > 0) {
          const positions = particleGeometryRef.current.getAttribute('position') as THREE.BufferAttribute;
          const opacities = particleGeometryRef.current.getAttribute('opacity') as THREE.BufferAttribute;
          const sizes = particleGeometryRef.current.getAttribute('size') as THREE.BufferAttribute;
          
          particlesDataRef.current.forEach((particle, i) => {
            // Breathing effect - subtle movement
            const breathCycle = time * 0.8;
            const breathIntensity = (Math.sin(breathCycle) + 1) * 0.01;
            
            // Hologram instability - random position displacement
            const instability = Math.sin(time * particle.flickerSpeed + particle.interferencePhase) * 0.02;
            
            // Speech animation - improved mouth movement
            let speechMovementY = 0;
            let speechMovementX = 0;
            if ((isStreamingRef.current || isSpeakingRef.current) && particle.region === 'mouth') {
              // More dynamic animation for TTS vs streaming
              const frequency = isSpeakingRef.current ? 12.0 : 8.0; // Faster for TTS
              const baseAmplitude = isSpeakingRef.current ? 0.06 : 0.04; // Bigger movement for TTS
              
              // Variable amplitude based on "volume" (simulated with time variations)
              const volumeVariation = Math.sin(time * 2.5) * 0.5 + 1.0; // 0.5 to 1.5
              const amplitude = baseAmplitude * volumeVariation;
              
              // Main speech wave - synchronized for all particles
              const speechWave = Math.sin(time * frequency);
              
              // Distinguish between upper and lower lip
              if (particle.subRegion === 'upper_lip') {
                // Upper lip moves up when mouth opens
                speechMovementY = speechWave * amplitude * 0.8;
              } else if (particle.subRegion === 'lower_lip') {
                // Lower lip moves down when mouth opens
                speechMovementY = -speechWave * amplitude;
              }
              
              // Horizontal stretch (lips widen during speech) - synchronized
              const horizontalPosition = Math.abs(particle.basePosition.x);
              const stretchFactor = Math.sin(time * frequency * 0.5) * 0.02;
              speechMovementX = stretchFactor * horizontalPosition * 2;
            }
            
            // Eye gaze animation - pupils move slightly during interaction
            let gazeMovementX = 0;
            let gazeMovementY = 0;
            if (particle.subRegion === 'left_pupil' || particle.subRegion === 'right_pupil') {
              if (isStreamingRef.current || isSpeakingRef.current || isListeningRef.current) {
                // Subtle eye movement during interaction
                const gazeSpeed = 0.4;
                const gazeAmplitude = 0.015;
                
                // Slight side-to-side and up-down movement
                gazeMovementX = Math.sin(time * gazeSpeed) * gazeAmplitude;
                gazeMovementY = Math.sin(time * gazeSpeed * 0.7 + 1) * gazeAmplitude * 0.5;
                
                // More movement when speaking
                if (isStreamingRef.current || isSpeakingRef.current) {
                  gazeMovementX *= 1.3;
                  gazeMovementY *= 1.3;
                }
              }
            }
            
            // Blinking effect - eye particles fade during blinks
            let blinkOpacity = 1.0;
            if (particle.region === 'eyes') {
              if (time >= nextBlinkTimeRef.current) {
                const blinkDuration = 0.15;
                const blinkElapsed = time - nextBlinkTimeRef.current;
                
                if (blinkElapsed < blinkDuration) {
                  const blinkProgress = blinkElapsed / blinkDuration;
                  if (blinkProgress < 0.5) {
                    blinkOpacity = 1.0 - (blinkProgress * 2) * 0.8;
                  } else {
                    blinkOpacity = 0.2 + ((blinkProgress - 0.5) * 2) * 0.8;
                  }
                } else if (blinkElapsed > blinkDuration) {
                  nextBlinkTimeRef.current = time + 2 + Math.random() * 4;
                }
              }
            }
            
            // Update particle position
            positions.setXYZ(
              i,
              particle.basePosition.x + instability + speechMovementX + gazeMovementX,
              particle.basePosition.y + breathIntensity + speechMovementY + gazeMovementY,
              particle.basePosition.z + instability * 0.5
            );
            
            // Update opacity with flicker effect
            const flicker = Math.sin(time * particle.flickerSpeed + particle.interferencePhase) * 0.3 + 0.7;
            opacities.setX(i, particle.baseOpacity * flicker * blinkOpacity);
            
            // Size variation for hologram effect
            const sizeVariation = Math.sin(time * 1.5 + particle.interferencePhase) * 0.5 + 1.0;
            sizes.setX(i, particle.size * sizeVariation);
          });
          
          positions.needsUpdate = true;
          opacities.needsUpdate = true;
          sizes.needsUpdate = true;
        }
        
        // Whole system rotation and movement for life-like behavior
        if (particleSystemRef.current) {
          // Subtle head movement
          const headTilt = Math.sin(time * 0.3) * 0.05;
          const headNod = Math.sin(time * 0.2) * 0.03;
          
          // Enhanced movement during interaction
          let movementMultiplier = 1.0;
          if (isStreamingRef.current || isSpeakingRef.current) {
            movementMultiplier = isSpeakingRef.current ? 1.8 : 1.5; // More movement for TTS
          } else if (isListeningRef.current) {
            movementMultiplier = 1.2;
          }
          
          particleSystemRef.current.rotation.y = headTilt * movementMultiplier;
          particleSystemRef.current.rotation.x = headNod * movementMultiplier;
          
          // Breathing scale effect - bigger overall scale
          const breathScale = 0.7 + Math.sin(time * 0.8) * 0.02;
          particleSystemRef.current.scale.set(breathScale, breathScale, breathScale);
        }

        renderer.render(scene, camera);
      };

      animate();

    } catch (error) {
      console.error('Error initializing hologram:', error);
    }

    // Cleanup
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      
      // Cleanup resources
      resourcesRef.current.forEach(resource => {
        if ('dispose' in resource) {
          resource.dispose();
        }
      });
      
      if (rendererRef.current && mountRef.current?.contains(rendererRef.current.domElement)) {
        mountRef.current.removeChild(rendererRef.current.domElement);
        rendererRef.current.dispose();
      }
    };
  }, []);

  // Handle resize
  useEffect(() => {
    const handleResize = () => {
      if (!rendererRef.current || !cameraRef.current || !mountRef.current) return;
      
      const width = mountRef.current.clientWidth;
      const height = mountRef.current.clientHeight;
      
      cameraRef.current.aspect = width / height;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(width, height);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    if (mountRef.current) {
      resizeObserver.observe(mountRef.current);
      handleResize();
    }

    return () => resizeObserver.disconnect();
  }, [isInitialized]);

  // Update particle colors based on chat type - Star Wars blue hologram
  useEffect(() => {
    if (particleMaterialRef.current) {
      // Always keep blue hologram color like Star Wars
      // Chat type doesn't change the color - it's always blue
      // This effect is kept for potential future customization
    }
  }, [chatType]);

  return (
    <div className="w-full h-full relative">
      <div 
        ref={mountRef} 
        className="w-full h-full overflow-hidden"
      />
      
    </div>
  );
}