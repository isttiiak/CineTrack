import { useEffect, useMemo, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { buildTasteCardData, renderTasteCardPng } from '@/lib/tasteCard';
import type { Period, Stats } from '@/lib/stats';

interface Props {
  open: boolean;
  onClose: () => void;
  stats: Stats;
  period: Period;
  userName?: string;
}

/**
 * Generates a 1080x1350 CineVisto Wrapped / Taste Card PNG completely inside the browser
 * so users can preview, download, or share it without sending any data to a server.
 */
export function ShareCardDialog({ open, onClose, stats, period, userName }: Props) {
  const data = useMemo(() => buildTasteCardData(stats, period, userName), [stats, period, userName]);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let objectUrl: string | null = null;
    setError(false);
    renderTasteCardPng(data)
      .then((b) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(b);
        setBlob(b);
        setUrl(objectUrl);
      })
      .catch(() => { if (active) setError(true); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, data]);

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined';

  const handleDownload = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = data.filename;
    a.click();
  };

  const handleShare = async () => {
    if (!blob || !canShare) return;
    const file = new File([blob], data.filename, { type: 'image/png' });
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      handleDownload();
      return;
    }
    try {
      await navigator.share({ files: [file], title: data.title });
    } catch { /* user cancelled share sheet */ }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{period === 'all' ? 'Shareable taste card' : `CineVisto Wrapped · ${period}`}</DialogTitle>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Generated locally in your browser — nothing is uploaded.
          </p>
        </DialogHeader>

        <div className="mt-2 flex justify-center">
          {error ? (
            <p className="py-12 text-xs text-red-400">Could not render card image in this browser.</p>
          ) : url ? (
            <img
              src={url}
              alt={data.title}
              className="max-h-[58vh] w-auto rounded-xl border shadow-xl"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          ) : (
            <div className="aspect-[4/5] w-64 animate-pulse rounded-xl" style={{ background: 'var(--bg-elevated)' }} />
          )}
        </div>

        <div className="mt-3 flex justify-end gap-2">
          {canShare && (
            <Button type="button" variant="outline" size="sm" onClick={handleShare} disabled={!blob} className="gap-1.5">
              <Share2 className="h-3.5 w-3.5" /> Share
            </Button>
          )}
          <Button type="button" size="sm" onClick={handleDownload} disabled={!url} className="gap-1.5">
            <Download className="h-3.5 w-3.5" /> Download PNG
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
