import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../auth/AuthProvider';
import { APP_NAME } from '../config';
import { I18nProvider } from '../i18n/I18nProvider';
import { setLanguage } from '../i18n/language';
import { makeUser, renderApp } from '../test/render';

/** O app inteiro SEM sessão (visitante), na rota `path`. */
function renderAnonymous(path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <I18nProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => setLanguage('en'));
afterEach(() => vi.unstubAllGlobals());

describe('página inicial pública do Papelzin', () => {
  it('sem login, / mostra a landing page pop-art do Papelzin e o papelzin de exemplo interativo', async () => {
    renderAnonymous();

    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })).toHaveTextContent(
      APP_NAME,
    );
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );

    await userEvent.click(screen.getByRole('button', { name: /Open slip!/i }));
    expect(screen.getByText(/YOU DREW: UNCLE CARLOS/i)).toBeInTheDocument();
  });

  it('logado, / mostra a página inicial; o painel só abre pelo "Sign in"', async () => {
    renderApp('/', makeUser());

    const signIn = await screen.findAllByRole('link', { name: 'Sign in' }, { timeout: 5000 });
    expect(screen.queryByRole('link', { name: 'Security' })).not.toBeInTheDocument();

    await userEvent.click(signIn[0]!);
    expect(await screen.findByRole('link', { name: 'Security' })).toBeInTheDocument();
  });

  it('as outras rotas logadas continuam mandando para o login', async () => {
    renderAnonymous('/account');

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('o e-mail da chamada final chega preenchido no cadastro', async () => {
    renderAnonymous();

    await userEvent.type(
      await screen.findByLabelText('your email', {}, { timeout: 5000 }),
      'ana@example.com',
    );
    await userEvent.click(screen.getByRole('button', { name: /Start now/i }));

    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('ana@example.com');
  });
});
