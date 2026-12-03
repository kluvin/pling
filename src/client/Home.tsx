import { useState } from "react";
import type { Mode } from "../shared/game";
import { isValidRoomCode, normalizeRoomCode, randomRoomCode } from "../shared/names";
import { navigate } from "./App";
import { Button, Modal } from "./components/ui";
import { m } from "./i18n";
import { LanguagePicker } from "./components/LanguagePicker";

export function Home() {
  const [code, setCode] = useState("");
  const [showRules, setShowRules] = useState(false);
  const create = (mode: Mode) => navigate(`/r/${randomRoomCode()}?mode=${mode}`);
  const normalized = normalizeRoomCode(code);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-5 py-10">
      <header className="space-y-2 text-center">
        <img src="/logo.svg" alt="" className="mx-auto h-16 w-16" />
        <h1 className="text-5xl font-black tracking-tight">Pling</h1>
        <p className="text-stone-500">{m.home_tagline()}</p>
      </header>

      <section className="space-y-3">
        <Button className="w-full py-4 text-base" onClick={() => create("vs")}>
          {m.home_new_vs()}
        </Button>
        <Button variant="secondary" className="w-full py-4 text-base" onClick={() => create("ffa")}>
          {m.home_new_ffa()}
        </Button>
      </section>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (isValidRoomCode(normalized)) navigate(`/r/${normalized}`);
        }}
      >
        <label className="block text-sm text-stone-600" htmlFor="room-code">
          {m.home_join_label()}
        </label>
        <div className="flex gap-2">
          <input
            id="room-code"
            className="min-w-0 flex-1 rounded-xl bg-white px-4 py-3 uppercase tracking-widest ring-1 ring-stone-300 outline-none focus:ring-2 focus:ring-ink"
            placeholder={m.home_code_placeholder()}
            autoCapitalize="characters"
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button type="submit" disabled={!isValidRoomCode(normalized)}>
            {m.join()}
          </Button>
        </div>
      </form>

      <Button variant="ghost" className="mx-auto" onClick={() => setShowRules(true)}>
        {m.how_to_play()}
      </Button>

      {showRules && (
        <Modal title={m.how_to_play()} onClose={() => setShowRules(false)}>
          <div className="space-y-4 text-sm font-medium text-stone-700">
            <ol className="list-decimal space-y-2 pl-5">
              <li>{m.rules_1()}</li>
              <li>{m.rules_2()}</li>
              <li>{m.rules_3()}</li>
              <li>{m.rules_4()}</li>
            </ol>
            <h3 className="font-bold text-ink">{m.mode_vs()}</h3>
            <p>{m.rules_vs()}</p>
            <h3 className="font-bold text-ink">{m.mode_ffa()}</h3>
            <p>{m.rules_ffa()}</p>
            <p className="text-stone-500">{m.rules_spotify()}</p>
            <p className="text-stone-500">{m.rules_own()}</p>
          </div>
        </Modal>
      )}

      <LanguagePicker className="mx-auto" />
    </main>
  );
}
