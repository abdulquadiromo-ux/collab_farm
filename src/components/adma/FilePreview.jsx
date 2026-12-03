import { useState } from 'react';
import { Eye, ExternalLink, FileText } from 'lucide-react';
import { Button, Modal } from '../ui/index.js';

const isPreviewableUrl = (value) => /^(https?:\/\/|\/|blob:|data:)/i.test(String(value || '').trim());
export const fileUrl = (file) => typeof file === 'string'
  ? file
  : file?.url || file?.file_url || file?.download_url || file?.downloadUrl || file?.path || '';
export const fileName = (file) => typeof file === 'string'
  ? file
  : file?.filename || file?.file_name || file?.name || file?.original_name || '';

function cleanFileName(value, source) {
  const candidate = String(value || '').trim();
  if (candidate && !/^(https?:\/\/|\/|blob:|data:)/i.test(candidate)) return candidate;
  try {
    const path = new URL(source, window.location.origin).pathname;
    const lastPart = decodeURIComponent(path.split('/').filter(Boolean).pop() || '');
    return lastPart || 'Submitted file';
  } catch {
    return 'Submitted file';
  }
}

function fileKind(url, name = '') {
  const source = `${name} ${url}`.toLowerCase().split(/[?#]/)[0];
  if (/\.(png|jpe?g|gif|webp|bmp|avif)$/.test(source) || /^data:image\//i.test(url)) return 'image';
  if (/\.pdf$/.test(source) || /^data:application\/pdf/i.test(url)) return 'pdf';
  return 'document';
}

export default function FilePreview({ url, name = 'Submitted file', label = 'document' }) {
  const [open, setOpen] = useState(false);
  const source = String(fileUrl(url) || '').trim();
  if (!isPreviewableUrl(source)) return null;
  const suppliedName = String(name || '').trim();
  const displayName = suppliedName && suppliedName !== 'Submitted file'
    ? suppliedName
    : cleanFileName(fileName(url), source);
  const kind = fileKind(source, displayName);

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} aria-label={`Preview ${label}`}>
        <Eye size={14} />Preview
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={displayName}
        wide
        footer={(
          <Button variant="outline" onClick={() => setOpen(false)}>Close preview</Button>
        )}
      >
        <div style={{ padding: 16, minHeight: 280, display: 'grid', placeItems: 'center' }}>
          {kind === 'image' ? (
            <img src={source} alt={displayName} style={{ display: 'block', maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain' }} />
          ) : kind === 'pdf' ? (
            <iframe title={displayName} src={`${source}#toolbar=1&navpanes=0`} style={{ width: '100%', height: '70vh', border: '1px solid var(--grey-200)', borderRadius: 8 }} />
          ) : (
            <div className="stack-sm" style={{ justifyItems: 'center', textAlign: 'center' }}>
              <FileText size={36} />
              <p className="small muted">This file type may not preview in the browser. You can open it in a new tab.</p>
              <a href={source} target="_blank" rel="noreferrer">Open file <ExternalLink size={14} /></a>
              <iframe title={displayName} src={source} style={{ width: '100%', minWidth: 480, height: '55vh', border: '1px solid var(--grey-200)', borderRadius: 8 }} />
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
