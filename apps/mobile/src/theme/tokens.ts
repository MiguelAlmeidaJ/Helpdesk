export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

const shared = {
  brandGreen: '#65F58D',
  primary: '#0D6EFD',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC3545',
  info: '#0284C7'
};

export const palettes = {
  light: {
    ...shared,
    page: '#F3F6FA',
    surface: '#FFFFFF',
    surfaceAlt: '#EDF3F8',
    surfaceElevated: '#FFFFFF',
    border: '#D7E1EA',
    text: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    control: '#FFFFFF'
  },
  dark: {
    ...shared,
    primary: '#65F58D',
    page: '#080A0B',
    surface: '#111315',
    surfaceAlt: '#191D1F',
    surfaceElevated: '#202527',
    border: '#303638',
    text: '#F5F7F8',
    textSecondary: '#C5C9CC',
    textMuted: '#9CA3A8',
    control: '#181B1D'
  }
} as const;

export const statusColors: Record<string, string> = {
  scheduled: '#6F42C1',
  waiting: '#6C757D',
  in_progress: '#0D6EFD',
  on_hold: '#FD7E14',
  concluded: '#20C997',
  finalized: '#15B33A',
  unknown: '#64748B'
};

export const priorityColors = ['#6C757D', '#28A745', '#FFC107', '#FF8C00', '#DC3545'];
export const areaColors = {
  ti: '#007BFF',
  devops: '#C23A1B',
  marketing: '#109618',
  qa: '#6F42C1'
} as const;
