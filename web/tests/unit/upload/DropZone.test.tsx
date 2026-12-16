import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DropZone } from '@/components/upload/DropZone';

const f = (name: string, size: number) => Object.defineProperty(new File(['x'], name), 'size', { value: size }) as File;
const drop = (files: File[]) => fireEvent.drop(screen.getByTestId('dropzone'), { dataTransfer: { files } });

describe('DropZone', () => {
  it('sends only acceptable files and shows rejection messages', () => {
    const onFiles = vi.fn();
    render(<DropZone onFiles={onFiles} existingCount={0} />);
    drop([f('notes.pdf', 1024 * 1024), f('virus.exe', 10), f('huge.pdf', 51 * 1024 * 1024)]);
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(onFiles.mock.calls[0][0].map((x: File) => x.name)).toEqual(['notes.pdf']);
    expect(screen.getByText("AURA can't read this file type yet. Use PDF, PowerPoint, Word, text or JPG/PNG.")).toBeInTheDocument();
    expect(screen.getByText('This file is over 50 MB. Try splitting it or exporting a smaller PDF.')).toBeInTheDocument();
  });
  it('rejects the 31st file', () => {
    const onFiles = vi.fn();
    render(<DropZone onFiles={onFiles} existingCount={30} />);
    drop([f('notes.pdf', 1024)]);
    expect(onFiles).not.toHaveBeenCalled();
    expect(screen.getByText('A subject can hold up to 30 files.')).toBeInTheDocument();
  });
});
