const shared = { blue: '#4776F5', purple: '#8B72ED', orange: '#DF712A', radius: 26 };
export const palettes = {
  light: { ...shared, background: '#F7F8FC', surface: '#FFFFFF', subtle: '#F1F3FB', text: '#17203A', muted: '#62708B', border: '#E6EAF4', track: '#E6EAF8', accent: '#3D62D5', positive: '#267B60' },
  dark: { ...shared, background: '#101116', surface: '#1A1D28', subtle: '#232737', text: '#F5F6FC', muted: '#A6B0CA', border: '#2C3245', track: '#323A54', accent: '#9CAFFF', positive: '#80D2B2' },
};
export type Palette = typeof palettes.light;
