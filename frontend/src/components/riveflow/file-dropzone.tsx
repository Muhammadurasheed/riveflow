'use client';

import { FileCheck2, UploadCloud } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { cn } from '@/lib/utils';

interface FileDropzoneProps {
  label: string;
  hint?: string;
  accept?: string;
  maxSizeMb?: number;
  selectedFileName?: string | null;
  onFileSelected: (file: File) => void;
  error?: string;
}

export function FileDropzone({
  label,
  hint = 'JPG, PNG, WebP or PDF up to 10 MB',
  accept = 'image/jpeg,image/png,image/webp,application/pdf',
  maxSizeMb = 10,
  selectedFileName,
  onFileSelected,
  error,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > maxSizeMb * 1024 * 1024) {
      setLocalError(`That file is larger than ${maxSizeMb} MB. Please choose a smaller one.`);
      return;
    }
    setLocalError(null);
    onFileSelected(file);
  };

  const displayError = error ?? localError;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-ink-950">{label}</p>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={cn(
          'flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed bg-surface p-5 text-center transition-colors hover:bg-surface-2 cursor-pointer',
          displayError ? 'border-danger' : 'border-line',
        )}
      >
        {selectedFileName ? (
          <>
            <FileCheck2 className="h-7 w-7 text-success" strokeWidth={1.75} />
            <p className="text-sm font-semibold text-ink-950">{selectedFileName}</p>
            <p className="text-xs text-river-700">Tap to replace file</p>
          </>
        ) : (
          <>
            <UploadCloud className="h-7 w-7 text-river-700" strokeWidth={1.75} />
            <p className="text-sm font-semibold text-ink-950">Tap to choose a file</p>
            <p className="text-xs text-ink-600">{hint}</p>
          </>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleFile}
        className="sr-only"
      />
      {displayError && <p className="text-xs font-medium text-danger">{displayError}</p>}
    </div>
  );
}
