import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Home from './Home';
import * as services from '@/services';

vi.mock('@/services', () => ({ fetchReplay: vi.fn(), fetchReplayApi: vi.fn() }));

const replay = { replayVersion: '1.0', players: [], monsters: [], outputId: 'output-1' };

describe('Home', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the upload and placeholder views without database requests', () => {
    render(
      <BrowserRouter>
        <Home />
      </BrowserRouter>
    );
    expect(screen.getByText('Select file')).toBeInTheDocument();
    expect(screen.getByText(/Statistics will be shown/)).toBeInTheDocument();
    expect(services.fetchReplay).not.toHaveBeenCalled();
    expect(services.fetchReplayApi).not.toHaveBeenCalled();
  });

  it('selects a file and sends it to the parser API', async () => {
    vi.mocked(services.fetchReplayApi).mockResolvedValue(replay);
    render(
      <BrowserRouter>
        <Home />
      </BrowserRouter>
    );
    const input = screen.getByDisplayValue('') as HTMLInputElement;
    const file = new File(['data'], 'replay.rrf', { type: 'application/octet-stream' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(services.fetchReplayApi).toHaveBeenCalled());
    expect(vi.mocked(services.fetchReplayApi).mock.calls[0][0]).toBeInstanceOf(FormData);
  });

  it('loads a replay from a route output ID', async () => {
    vi.mocked(services.fetchReplay).mockResolvedValue(replay);
    render(
      <MemoryRouter initialEntries={['/replay/output-1']}>
        <Routes>
          <Route path="/replay/:outputId" element={<Home />} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() =>
      expect(services.fetchReplay).toHaveBeenCalledWith(
        expect.stringContaining('/output-1'),
        expect.any(AbortController)
      )
    );
  });

  it('shows the error state when parsing fails', async () => {
    vi.mocked(services.fetchReplayApi).mockRejectedValue(new Error('parse failed'));
    render(
      <BrowserRouter>
        <Home />
      </BrowserRouter>
    );
    const input = screen.getByDisplayValue('') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['data'], 'replay.rrf')] } });
    await waitFor(() => expect(services.fetchReplayApi).toHaveBeenCalled());
  });

  it('handles unexpected errors during path normalization, including on retry', async () => {
    const originalUrl = window.location.href;
    window.history.pushState({}, '', '/unexpected-path');
    const failure = new Error('history unavailable');
    const replaceState = vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
      throw failure;
    });
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(services.fetchReplayApi).mockResolvedValue(replay);

    try {
      render(
        <MemoryRouter>
          <Home />
        </MemoryRouter>
      );
      fireEvent.change(screen.getByLabelText(/Select file/), {
        target: { files: [new File(['data'], 'replay.rrf')] },
      });

      expect(
        await screen.findByText('An error occurred while parsing the replay.')
      ).toBeInTheDocument();
      expect(screen.queryByText('Parsing your replay. Please wait.')).not.toBeInTheDocument();
      expect(logError).toHaveBeenCalledWith('Unexpected error while parsing the replay:', failure);

      fireEvent.click(screen.getByRole('button', { name: 'Click me to retry' }));
      await waitFor(() => expect(logError).toHaveBeenCalledTimes(2));
      expect(screen.getByText('An error occurred while parsing the replay.')).toBeInTheDocument();
    } finally {
      replaceState.mockRestore();
      logError.mockRestore();
      window.history.replaceState({}, '', originalUrl);
    }
  });
});
