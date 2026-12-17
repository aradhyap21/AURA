import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Source } from '@/lib/api/types';
import { SlideViewer } from '@/components/topic/SlideViewer';

let source: Source;
vi.mock('@/lib/api/hooks', () => ({ useSource: () => ({ data: source }) }));
const refs = [{ sourceId: 's1', label: 'p3' }];

describe('SlideViewer', () => {
  it('renders a placeholder, not an <img src="">, when there is no image', () => {
    source = { id: 's1', fileName: 'notes.pdf', locator: 'page 3', imageUrl: '', caption: 'Paging splits memory.' };
    const { container } = render(<SlideViewer sources={refs} selectedId="s1" onSelect={() => {}} />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('No preview for this file type')).toBeInTheDocument();
    expect(screen.getAllByText('notes.pdf · page 3').length).toBeGreaterThan(0);
    expect(screen.getByTestId('slide-caption')).toHaveTextContent('Paging splits memory.');
  });
  it('renders the image when there is one', () => {
    source = { id: 's1', fileName: 'deck.pptx', locator: 'slide 3', imageUrl: '/slides/x.svg', caption: null };
    render(<SlideViewer sources={refs} selectedId="s1" onSelect={() => {}} />);
    expect(screen.getByRole('img')).toHaveAttribute('src');
    expect(screen.queryByTestId('slide-placeholder')).toBeNull();
  });
});
