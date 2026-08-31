// Fallback em memória usado apenas por testes sem resolução de extensão nativa.
let refreshToken: string | null = null;

export const sessionStorage = {
  getRefreshToken: () => Promise.resolve(refreshToken),
  setRefreshToken: (token: string) => {
    refreshToken = token;
    return Promise.resolve();
  },
  clear: () => {
    refreshToken = null;
    return Promise.resolve();
  }
};
