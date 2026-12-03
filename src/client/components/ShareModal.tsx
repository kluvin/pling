import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { SpotifyLink } from "../../shared/game";
import { LINK_KINDS } from "../spotifyLinks";
import { Button, Modal } from "./ui";

export function ShareModal({ code, spotifyLink, onClose }: { code: string; spotifyLink: SpotifyLink | null; onClose: () => void }) {
  const url = `${window.location.origin}/r/${code}`;
  const [svg, setSvg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toString(url, { type: "svg", margin: 1 }).then(setSvg).catch(() => setSvg(""));
  }, [url]);

  return (
    <Modal title="Invite players" onClose={onClose}>
      <div className="space-y-4 text-center">
        <p className="text-sm text-stone-500">Scan to join, or enter the code on the Pling home page.</p>
        <div className="mx-auto w-56 rounded-2xl bg-white p-3" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-4xl font-black tracking-widest">{code}</p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true))}
          >
            {copied ? "Copied!" : "Copy link"}
          </Button>
          {"share" in navigator && (
            <Button className="flex-1" onClick={() => navigator.share({ title: "Join my Pling game", url }).catch(() => {})}>
              Share
            </Button>
          )}
        </div>
        {spotifyLink && (
          <p className="text-sm text-stone-600">
            Players also get a button for the {LINK_KINDS[spotifyLink.kind].name}:{" "}
            <a className="break-all underline" href={spotifyLink.url} target="_blank" rel="noreferrer">
              {spotifyLink.url}
            </a>
          </p>
        )}
      </div>
    </Modal>
  );
}
