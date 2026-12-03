import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { SpotifyLink } from "../../shared/game";
import { linkKind } from "../spotifyLinks";
import { Button, Modal } from "./ui";
import { m } from "../i18n";

export function ShareModal({ code, spotifyLink, onClose }: { code: string; spotifyLink: SpotifyLink | null; onClose: () => void }) {
  const url = `${window.location.origin}/r/${code}`;
  const [svg, setSvg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toString(url, { type: "svg", margin: 1 }).then(setSvg).catch(() => setSvg(""));
  }, [url]);

  return (
    <Modal title={m.invite_players()} onClose={onClose}>
      <div className="space-y-4 text-center">
        <p className="text-sm text-stone-500">{m.scan_to_join()}</p>
        <div className="mx-auto w-56 rounded-2xl bg-white p-3" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-4xl font-black tracking-widest">{code}</p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true))}
          >
            {copied ? m.copied() : m.copy_link()}
          </Button>
          {"share" in navigator && (
            <Button className="flex-1" onClick={() => navigator.share({ title: m.share_title(), url }).catch(() => {})}>
              {m.share()}
            </Button>
          )}
        </div>
        {spotifyLink && (
          <p className="text-sm text-stone-600">
            {m.share_spotify({ name: linkKind(spotifyLink.kind).name })}{" "}
            <a className="break-all underline" href={spotifyLink.url} target="_blank" rel="noreferrer">
              {spotifyLink.url}
            </a>
          </p>
        )}
      </div>
    </Modal>
  );
}
