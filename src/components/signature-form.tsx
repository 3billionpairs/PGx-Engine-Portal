"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Eraser, Upload } from "lucide-react";
import { saveSignature, type Result } from "@/app/actions";

const W = 600, H = 200;

/** Draw a signature with mouse, pen or finger, or upload a scan. Saved as a PNG. */
export function SignatureForm() {
  const [state, action, pending] = useActionState<Result, FormData>(saveSignature, {});
  const canvas = useRef<HTMLCanvasElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [image, setImage] = useState("");
  const drawing = useRef(false);

  const ctx = () => {
    const c = canvas.current!.getContext("2d")!;
    c.lineWidth = 3.2; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = "#13233a";
    return c;
  };
  const clear = () => { ctx().clearRect(0, 0, W, H); setImage(""); };
  const at = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height] as const;
  };

  const down = (e: React.PointerEvent) => {
    drawing.current = true;
    canvas.current!.setPointerCapture(e.pointerId);
    const c = ctx(); c.beginPath(); c.moveTo(...at(e));
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const c = ctx(); c.lineTo(...at(e)); c.stroke();
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setImage(canvas.current!.toDataURL("image/png"));
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const s = Math.min(W / img.width, H / img.height);
      const c = ctx(); c.clearRect(0, 0, W, H);
      c.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
      URL.revokeObjectURL(img.src);
      setImage(canvas.current!.toDataURL("image/png"));
    };
    img.src = URL.createObjectURL(file);
  };

  useEffect(() => {
    if (state.notice) { form.current?.reset(); clear(); }
  }, [state]);

  return (
    <form ref={form} action={action} className="space-y-4">
      <fieldset>
        <legend className="label">Signs on the line</legend>
        <div className="grid grid-cols-2 gap-2">
          {[["approved", "Reviewed and approved by"], ["analysed", "Analysed by"]].map(([v, l], i) => (
            <label key={v} className="flex cursor-pointer items-center gap-2 rounded-md border border-rule px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:font-semibold">
              <input type="radio" name="role" value={v} defaultChecked={i === 0} className="accent-brand" /> {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="sig-name">Name as printed on reports</label>
        <input id="sig-name" name="name" className="input" placeholder="Dr. A. Sharma, MD (Pathology)" required />
      </div>
      <div>
        <label className="label" htmlFor="sig-des">Designation</label>
        <input id="sig-des" name="designation" className="input" placeholder="Laboratory Director" />
      </div>
      <div>
        <div className="mb-1.5 flex items-end justify-between">
          <span className="label mb-0">Signature</span>
          <div className="flex gap-1">
            <label className="btn btn-quiet btn-sm">
              <Upload className="size-3.5" aria-hidden /> Upload scan
              <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
            </label>
            <button type="button" className="btn btn-quiet btn-sm" onClick={clear}>
              <Eraser className="size-3.5" aria-hidden /> Clear
            </button>
          </div>
        </div>
        <div className="relative rounded-md border border-rule bg-white">
          <canvas
            ref={canvas} width={W} height={H}
            className="block aspect-[3/1] w-full touch-none cursor-crosshair"
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
            aria-label="Signature drawing area"
          />
          <span className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-rule" aria-hidden />
          {!image && <span className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm text-ink-3">Sign here</span>}
        </div>
      </div>
      <input type="hidden" name="image" value={image} />
      {state.error && <p role="alert" className="text-sm font-semibold text-bad">{state.error}</p>}
      {state.notice && <p role="status" className="text-sm font-semibold text-ok">{state.notice}</p>}
      <button className="btn btn-primary h-10 w-full" disabled={pending}>{pending ? "Saving…" : "Save signature"}</button>
    </form>
  );
}
