"use client";

import { useEffect, useRef } from "react";

import { Botao } from "@/components/base";

// Câmera em tela cheia (dentro da página) para ler o QR code da tela do admin (SCRUM-42).
// Usa o BarcodeDetector do navegador onde existir; senão, o jsqr (carregado só agora) lendo
// quadros do vídeo num canvas. Ao ler, para a câmera e devolve o texto; não vincula.

type Detector = { detect(fonte: CanvasImageSource): Promise<{ rawValue: string }[]> };
type ClasseDetector = {
  new (opcoes: { formats: string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
};

/** Uma leitura por quadro de vídeo: devolve o texto do QR ou nulo. */
type Ler = (video: HTMLVideoElement) => Promise<string | null>;

async function leitorDoNavegador(): Promise<Ler | null> {
  const Classe = (globalThis as { BarcodeDetector?: ClasseDetector }).BarcodeDetector;
  if (!Classe) return null;
  try {
    const formatos = (await Classe.getSupportedFormats?.()) ?? ["qr_code"];
    if (!formatos.includes("qr_code")) return null;
    const detector = new Classe({ formats: ["qr_code"] });
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
  } catch {
    return null;
  }
}

// Quadro reduzido: o QR da tela do admin ocupa boa parte da imagem e o jsqr fica bem mais rápido.
const LADO_MAXIMO = 640;

async function leitorJsqr(): Promise<Ler> {
  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const contexto = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    const { videoWidth: largura, videoHeight: altura } = video;
    if (!contexto || !largura || !altura) return null;
    const escala = Math.min(1, LADO_MAXIMO / Math.max(largura, altura));
    canvas.width = Math.round(largura * escala);
    canvas.height = Math.round(altura * escala);
    contexto.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imagem = contexto.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(imagem.data, imagem.width, imagem.height, { inversionAttempts: "attemptBoth" })?.data ?? null;
  };
}

const INTERVALO_MS = 150;

export type LeitorQrProps = {
  /** Texto lido do QR (a câmera já foi parada). */
  aoLer: (texto: string) => void;
  /** Sem câmera, permissão negada ou navegador sem getUserMedia. */
  aoFalhar: () => void;
  aoCancelar: () => void;
};

export function LeitorQr({ aoLer, aoFalhar, aoCancelar }: LeitorQrProps) {
  const video = useRef<HTMLVideoElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  // As funções mudam a cada render de quem chama; o efeito roda uma vez só.
  const avisos = useRef({ aoLer, aoFalhar, aoCancelar });
  useEffect(() => {
    avisos.current = { aoLer, aoFalhar, aoCancelar };
  });

  useEffect(() => {
    let ativo = true;
    let fluxo: MediaStream | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;

    const parar = () => {
      ativo = false;
      clearTimeout(espera);
      fluxo?.getTracks().forEach((faixa) => faixa.stop());
      fluxo = null;
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("sem getUserMedia");
        fluxo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (!ativo || !video.current) return parar();
        video.current.srcObject = fluxo;
        await video.current.play().catch(() => {});
        const ler = (await leitorDoNavegador()) ?? (await leitorJsqr());
        const passo = async () => {
          if (!ativo || !video.current) return;
          let texto: string | null = null;
          try {
            texto = await ler(video.current);
          } catch {
            // quadro ruim: tenta o próximo
          }
          if (!ativo) return;
          if (texto) {
            parar();
            avisos.current.aoLer(texto);
            return;
          }
          espera = setTimeout(passo, INTERVALO_MS);
        };
        void passo();
      } catch {
        const estavaAtivo = ativo;
        parar();
        if (estavaAtivo) avisos.current.aoFalhar();
      }
    })();

    return parar;
  }, []);

  useEffect(() => {
    cancelar.current?.focus();
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") avisos.current.aoCancelar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Escanear QR code"
      className="fixed inset-0 z-50 flex flex-col bg-fundo"
    >
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video
          ref={video}
          muted
          playsInline
          autoPlay
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {/* Moldura onde pôr o QR. */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 aspect-square w-[min(70vw,60dvh,420px)] -translate-x-1/2 -translate-y-1/2 rounded-24 border-4 border-acao-selecao shadow-[0_0_0_9999px_theme(colors.veu.painel)]"
        />
      </div>
      <div className="flex flex-col items-center gap-4 border-t border-borda-nav bg-nav px-4 py-5 tablet:px-8">
        <p className="text-center text-18 text-texto-2">
          Aponte a câmera para o QR code da tela do admin.
        </p>
        <Botao
          ref={cancelar}
          variante="contorno"
          altura={56}
          texto={18}
          icone="x"
          className="w-full max-w-[420px]"
          onClick={aoCancelar}
        >
          Cancelar
        </Botao>
      </div>
    </div>
  );
}
