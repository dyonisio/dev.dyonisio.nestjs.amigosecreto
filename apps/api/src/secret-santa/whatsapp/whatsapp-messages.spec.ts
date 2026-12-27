import { buildDrawnWhatsappMessage } from './whatsapp-messages';

describe('buildDrawnWhatsappMessage', () => {
  it('inclui nome, apelido e todas as preferências preenchidas do amigo sorteado', () => {
    const text = buildDrawnWhatsappMessage({
      groupName: 'Amigo Havaiana 2026',
      giverName: 'Maria',
      target: {
        displayName: 'Ana Clara',
        nickname: 'Aninha',
        giftPreferences: {
          shoeSize: '37/38',
          style: 'Slide',
          favoriteColors: 'Rosa, Branco',
          avoidColors: 'Preto',
          clothingSize: 'M',
          wishlist: 'Havaianas Slide',
          links: 'https://havaianas.com.br',
          notes: 'Pode ser tradicional também!',
        },
      },
      revealUrl: 'https://papelzin.example/p/tok1',
    });

    expect(text).toContain('Oi, Maria! Você tirou:');
    expect(text).toContain('🎁 *Ana Clara (Aninha)*');
    expect(text).toContain('• Numeração: 37/38');
    expect(text).toContain('• Modelo / Estilo: Slide');
    expect(text).toContain('• Cores favoritas: Rosa, Branco');
    expect(text).toContain('• Cores a evitar: Preto');
    expect(text).toContain('• Tamanho de roupa: M');
    expect(text).toContain('• Lista de desejos: Havaianas Slide');
    expect(text).toContain('• Links: https://havaianas.com.br');
    expect(text).toContain('• Observações: Pode ser tradicional também!');
    expect(text).toContain('apenas uma sugestão');
    expect(text).toContain('https://papelzin.example/p/tok1');
  });

  it('trata amigo sorteado sem apelido e sem preferências preenchidas', () => {
    const text = buildDrawnWhatsappMessage({
      groupName: 'Família',
      giverName: 'João',
      target: {
        displayName: 'Tio Carlos',
        nickname: null,
        giftPreferences: null,
      },
      revealUrl: 'https://papelzin.example/p/tok2',
    });

    expect(text).toContain('🎁 *Tio Carlos*');
    expect(text).toContain('ainda não preenchidas');
    expect(text).toContain('https://papelzin.example/p/tok2');
  });

  it('usa fallback limpo quando target não está disponível', () => {
    const text = buildDrawnWhatsappMessage({
      groupName: 'Família',
      giverName: 'João',
      target: null,
      revealUrl: 'https://papelzin.example/p/tok3',
    });

    expect(text).toContain('descobrir quem você tirou');
    expect(text).toContain('https://papelzin.example/p/tok3');
  });
});
