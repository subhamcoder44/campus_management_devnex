import {
  Component,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { Canvas } from '@react-three/fiber';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/lib/cn';

export interface SceneCanvasProps {
  children: ReactNode;
  className?: string;
  camera?: ComponentProps<typeof Canvas>['camera'];
  interactive?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Handled gracefully by rendering CSS fallback
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

/**
 * Pure CSS radial-glow fallback shown when WebGL is unavailable or loading.
 */
function SceneCssFallback({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('h-full w-full bg-background', className)}
      style={{
        backgroundImage:
          'radial-gradient(circle at 28% 35%, rgba(79, 195, 242, 0.22), transparent 52%), radial-gradient(circle at 72% 65%, rgba(75, 73, 217, 0.26), transparent 55%)',
      }}
    />
  );
}

/**
 * Shared performance-aware wrapper around React Three Fiber's Canvas:
 * - Caps DPR at [1, 1.75]
 * - Pauses rendering when tab is hidden or canvas scrolls off-screen
 * - Falls back cleanly to CSS glow if WebGL is unsupported or fails
 */
export function SceneCanvas({
  children,
  className,
  camera = { position: [0, 0, 6], fov: 55 },
  interactive = false,
}: SceneCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  const [webGLSupported] = useState<boolean>(() => checkWebGLSupport());
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [isInView, setIsInView] = useState<boolean>(true);

  useEffect(() => {
    const handleVisibility = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { rootMargin: '120px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isActive = isTabVisible && isInView;
  const frameloop: 'always' | 'demand' | 'never' = !isActive
    ? 'never'
    : reducedMotion
      ? 'demand'
      : 'always';

  const fallback = <SceneCssFallback />;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        'h-full w-full',
        interactive ? 'pointer-events-auto' : 'pointer-events-none',
        className
      )}
    >
      {!webGLSupported ? (
        fallback
      ) : (
        <WebGLErrorBoundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <Canvas
              dpr={[1, 1.75]}
              frameloop={frameloop}
              camera={camera}
              gl={{
                antialias: true,
                powerPreference: 'high-performance',
                alpha: true,
              }}
            >
              {children}
            </Canvas>
          </Suspense>
        </WebGLErrorBoundary>
      )}
    </div>
  );
}
