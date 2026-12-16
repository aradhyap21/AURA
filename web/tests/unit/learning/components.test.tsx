import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { BloomBar } from '@/components/learning/BloomBar';
import { BloomLadder } from '@/components/learning/BloomLadder';
import { StatusBadge } from '@/components/learning/StatusBadge';
import { ConfidenceScale } from '@/components/learning/ConfidenceScale';
import { UsageMeter } from '@/components/common/UsageMeter';
import { initialProgress, type Confidence } from '@/lib/learning/rules';

const filled = () => screen.getAllByTestId('bloom-seg').filter((s) => s.getAttribute('data-on') === 'true');

describe('BloomBar', () => {
  it('not tested', () => {
    render(<BloomBar progress={initialProgress()} status="not_tested" />);
    expect(screen.getByRole('img', { name: 'Not tested yet' })).toBeInTheDocument();
    expect(filled()).toHaveLength(0);
  });
  it('level 2', () => {
    render(<BloomBar progress={{ ...initialProgress(), level: 2, answered: 3 }} status="in_progress" />);
    expect(screen.getByRole('img', { name: 'At Understand · next Apply' })).toBeInTheDocument();
    expect(filled()).toHaveLength(2);
    expect(filled()[0].className).toContain('bg-accent');
  });
  it('complete', () => {
    render(<BloomBar progress={{ ...initialProgress(), level: 6, answered: 20, complete: true }} status="strong" />);
    expect(screen.getByRole('img', { name: 'Complete' })).toBeInTheDocument();
    expect(filled()).toHaveLength(6);
  });
  it('weak uses bg-bad', () => {
    render(<BloomBar progress={{ ...initialProgress(), level: 1, answered: 2 }} status="weak" />);
    expect(filled()[0].className).toContain('bg-bad');
  });
});

describe('small components', () => {
  it('ladder and badges', () => {
    render(<><BloomLadder level={3} complete={false} /><StatusBadge status="weak" misconception /></>);
    expect(screen.getByText('Apply').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('Weak')).toBeInTheDocument();
    expect(screen.getByText('Misconception')).toBeInTheDocument();
  });
  it('ConfidenceScale arrow keys', async () => {
    function Host() { const [v, setV] = useState<Confidence | null>(3); return <ConfidenceScale value={v} onChange={setV} />; }
    render(<Host />);
    const sure = screen.getByRole('radio', { name: 'Fairly' });
    sure.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Sure' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Unsure' })).toHaveAttribute('aria-checked', 'true');
  });
  it('UsageMeter', () => {
    const { rerender } = render(<UsageMeter used={27} limit={30} label="files" />);
    expect(screen.getByText('27 / 30 files').closest('p')).toHaveClass('text-hot');
    rerender(<UsageMeter used={30} limit={30} label="files" />);
    expect(screen.getByText('Limit reached')).toBeInTheDocument();
  });
});
