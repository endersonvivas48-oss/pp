import React, { useRef } from 'react';
import { Settings } from 'lucide-react';
import { SharedWebGLScene, useSharedWebglState } from './SharedWebGLStage';
import { virtualInput } from './virtualInput';
import { VirtualDpad } from './VirtualDpad';
import { gameAudio, isAndroidDevice } from './utils';
import { GOLD_PILL_STYLE } from './themeTokens';

const DEFAULT_INTERIOR_DPR: [number, number] = [1, 1.2];

export interface InteriorCanvasCamera {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  near: number;
  far: number;
}

export interface InteriorViewShellProps {
  sceneKey: string;
  camera: InteriorCanvasCamera;
  dpr?: [number, number];
  rootClassName?: string;
  sceneContent: React.ReactNode;
  contextLostBackground?: React.ReactNode;
  isHudVisible: boolean;
  headerLeft?: React.ReactNode;
  onOpenGameMenu?: () => void;
  isDialogueOpen: boolean;
  allowBackdropClose?: boolean;
  onCloseDialogue?: () => void;
  dialogueBanner?: React.ReactNode;
  dialogue?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Cáscara unificada para los 5 interiores 3D (`Shop`, `Workshop`, `Tavern`, `Coliseum`, `House`).
 * Centraliza `SharedWebGLScene`, recuperación `isContextLost`, `VirtualDpad`, botón `MENÚ`
 * con estética azul marino + dorado fino y backdrop del cuadro de diálogo.
 */
export const InteriorViewShell: React.FC<InteriorViewShellProps> = ({
  sceneKey,
  camera,
  dpr = DEFAULT_INTERIOR_DPR,
  rootClassName = 'overflow-hidden',
  sceneContent,
  contextLostBackground,
  isHudVisible,
  headerLeft,
  onOpenGameMenu,
  isDialogueOpen,
  allowBackdropClose = true,
  onCloseDialogue,
  dialogueBanner,
  dialogue,
  children,
}) => {
  const { isContextLost } = useSharedWebglState();
  const dialogueOverlayPointerDownRef = useRef(false);
  const isAndroid = isAndroidDevice();
  const blurMd = isAndroid ? '' : 'backdrop-blur-md';

  const menuButton = onOpenGameMenu ? (
    <button
      type="button"
      onClick={() => {
        gameAudio.playCrispClick();
        onOpenGameMenu();
      }}
      className={`pointer-events-auto h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-serif font-bold tracking-wider text-[#f3ecdc] hover:text-[#fff6e0] border hover:border-[#f0c05a]/85 flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0 touch-manipulation ${blurMd}`}
      style={GOLD_PILL_STYLE}
      aria-label="Abrir menú del juego"
      title="Abrir menú del juego (Esc)"
    >
      <Settings className="w-3.5 h-3.5 text-[#f0c05a] shrink-0" />
      <span>MENÚ</span>
    </button>
  ) : null;

  return (
    <div
      className={`flex-1 w-full min-h-0 relative z-10 flex flex-col pointer-events-none animate-fadeIn ${rootClassName}`}
    >
      <SharedWebGLScene sceneKey={sceneKey} shadows={false} dpr={dpr} camera={camera}>
        {sceneContent}
      </SharedWebGLScene>

      {isContextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 pointer-events-none overflow-hidden">
          {contextLostBackground}
          <div
            className={`relative z-10 px-4 py-2 rounded-2xl border text-[#f0c05a] font-serif text-xs shadow-xl ${blurMd}`}
            style={GOLD_PILL_STYLE}
          >
            Restaurando gráficos 3D...
          </div>
        </div>
      )}

      {isHudVisible &&
        (headerLeft ? (
          <div className="absolute top-3 inset-x-3 sm:inset-x-6 flex items-center justify-between gap-2 pointer-events-none z-30">
            {headerLeft}
            {menuButton}
          </div>
        ) : (
          menuButton && <div className="absolute top-3 right-3 z-30">{menuButton}</div>
        ))}

      {isHudVisible && <VirtualDpad />}

      {isDialogueOpen && dialogue && (
        <div
          className={`absolute inset-0 z-50 flex flex-col items-center justify-end p-2 sm:p-4 pb-4 sm:pb-8 pointer-events-auto ${
            isAndroid ? 'bg-[#020617]/82' : 'bg-[#020617]/55 backdrop-blur-sm'
          }`}
          onPointerDown={(e) => {
            e.stopPropagation();
            dialogueOverlayPointerDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (
              allowBackdropClose &&
              onCloseDialogue &&
              dialogueOverlayPointerDownRef.current &&
              e.target === e.currentTarget
            ) {
              dialogueOverlayPointerDownRef.current = false;
              virtualInput.reset();
              onCloseDialogue();
            }
          }}
        >
          {dialogueBanner}
          {dialogue}
        </div>
      )}

      {children}
    </div>
  );
};

export default InteriorViewShell;
