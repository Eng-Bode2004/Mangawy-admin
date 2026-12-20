// Shown wherever videos are uploaded, until uploads are allowed to stream.
import { useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { errorText, importApi } from '@/lib/api';
import { Field, Modal, useToast } from '@/components/ui';

/** Uploaded videos stay off until an admin confirms the streaming rights once. */
export function RightsBanner({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState('MANGAWY-OWN-UPLOADS');
  const [expires, setExpires] = useState(() => new Date(Date.now() + 5 * 365 * 86400_000).toISOString().slice(0, 10));
  const [territories, setTerritories] = useState('WW');
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await importApi.confirmRights({ reference, territories: territories.split(/[\s,]+/).filter(Boolean).map((t) => t.toUpperCase()), expiresAt: new Date(expires).toISOString() });
      toast('Streaming enabled for uploaded videos');
      setOpen(false);
      onDone();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="panel flex flex-wrap items-center justify-between gap-3 border-amber/40 p-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 text-amber" />
        <div>
          <p className="font-semibold">Uploaded videos won’t play yet</p>
          <p className="text-sm text-ink-muted">Confirm once that you hold the streaming rights for the videos you upload, and where. Processed episodes go live straight after.</p>
        </div>
      </div>
      <button className="btn-primary btn-sm" onClick={() => setOpen(true)}>Confirm streaming rights</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Streaming rights for uploaded videos" footer={<button form="rights" className="btn-primary btn-sm" disabled={busy}>Confirm</button>}>
        <form id="rights" onSubmit={save} className="space-y-3">
          <p className="text-sm text-ink-muted">This is recorded in the audit log as your confirmation. Only upload videos you are allowed to stream.</p>
          <Field label="Reference (contract or internal note)"><input className="input" value={reference} onChange={(e) => setReference(e.target.value)} required minLength={3} /></Field>
          <Field label="Countries" hint="WW for worldwide, or country codes: EG, SA, AE"><input className="input" value={territories} onChange={(e) => setTerritories(e.target.value)} /></Field>
          <Field label="Valid until"><input className="input" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} required /></Field>
        </form>
      </Modal>
    </div>
  );
}
