import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '../i18n';
import { LandingPage } from '../pages/LandingPage';
import { formatBytes } from '../services/api';
describe('SmartStudio AI Client Tests', () => {
    it('formats storage byte metrics cleanly', () => {
        expect(formatBytes(0)).toBe('0 B');
        expect(formatBytes(1024 * 1024 * 5)).toBe('5.0 MB');
    });
    it('renders SmartStudio AI landing page headline and CTA', () => {
        render(<MemoryRouter>
        <LandingPage />
      </MemoryRouter>);
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Every Memory,/i);
        expect(screen.getByText(/Try Live Selfie Search/i)).toBeInTheDocument();
    });
});
