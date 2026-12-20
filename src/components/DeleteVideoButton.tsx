import { Trash2 } from 'lucide-react';
import { errorText, importApi } from '@/lib/api';
import { uploader } from '@/lib/uploader';
import { ConfirmButton, useToast } from '@/components/ui';

/** Deletes an episode's uploaded video: from Mangawy and from storage. */
export function DeleteVideoButton({ episodeId, name, onDone }: { episodeId: string; name: string; onDone: () => void }) {
  const toast = useToast();
  return (
    <ConfirmButton
      label={
        <span className="inline-flex items-center gap-1.5">
          <Trash2 className="h-3.5 w-3.5" /> Delete video
        </span>
      }
      danger
      className="btn-ghost btn-sm text-rose hover:text-rose"
      confirm={`Delete the uploaded video of ${name}? Its files are permanently deleted from storage, with the thumbnail and subtitles that came with it. This cannot be undone. Links and embeds are kept.`}
      onConfirm={async () => {
        try {
          const out = await importApi.deleteVideo(episodeId);
          uploader.forgetEpisode(episodeId);
          const mb = out.freedBytes / 1024 / 1024;
          toast(`Video deleted from storage${mb >= 1 ? ` (${mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`} freed)` : ''}`);
        } catch (e) {
          toast(errorText(e), 'error');
        }
        // Also after an error: the video may already be switched off.
        onDone();
      }}
    />
  );
}
