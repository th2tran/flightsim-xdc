export const RADIO_CLIPS = {
  intercept: {
    line: 'COMMAND: Viper 1-1, command. Three unknowns crossing the coast, bearing zero-nine-zero. Turn east and investigate.',
    file: 'intercept.wav', voice: 'am_michael',
  },
  acknowledge: {
    line: 'VIPER 1-1: Copy, Command. Turning east and climbing to angels fifteen.',
    file: 'acknowledge.wav', voice: 'af_heart',
  },
  engage: {
    line: 'COMMAND: Radar confirms hostile tracks. You are cleared to engage.',
    file: 'engage.wav', voice: 'am_michael',
  },
  patrol: {
    line: 'COMMAND: Viper 1-1, command. Stay alert and monitor your radar.',
    file: 'patrol.wav', voice: 'am_michael',
  },
  ready: {
    line: 'VIPER 1-1: Copy, Command. Standing by.',
    file: 'ready.wav', voice: 'af_heart',
  },
  splash: {
    line: 'VIPER 1-1: Splash one. Target destroyed.',
    file: 'splash.wav', voice: 'af_heart',
  },
  victory: {
    line: 'COMMAND: Viper 1-1, victory confirmed. Return to base.',
    file: 'victory.wav', voice: 'am_michael',
  },
  splash0: {
    line: 'VIPER 1-1: Splash one. 0 hostiles remaining.',
    file: 'splash-0.wav', voice: 'af_heart',
  },
  splash1: {
    line: 'VIPER 1-1: Splash one. 1 hostile remaining.',
    file: 'splash-1.wav', voice: 'af_heart',
  },
  splash2: {
    line: 'VIPER 1-1: Splash one. 2 hostiles remaining.',
    file: 'splash-2.wav', voice: 'af_heart',
  },
  splash3: {
    line: 'VIPER 1-1: Splash one. 3 hostiles remaining.',
    file: 'splash-3.wav', voice: 'af_heart',
  },
  confirmed: {
    line: 'WINGMAN: Splash confirmed. Keep your eyes open.',
    file: 'confirmed.wav', voice: 'am_fenrir',
  },
  missile: {
    line: 'WINGMAN: Missile inbound! Break and deploy flares!',
    file: 'missile.wav', voice: 'am_fenrir',
  },
  hit: {
    line: "VIPER 1-1: We're hit! We're hit!",
    file: 'we_are_hit.wav', voice: 'af_heart',
    synthesisText: "We're HIT!", speed: 1.15, repeatPitch: 1.15,
  },
  clear: {
    line: 'WINGMAN: Missile no longer tracking you.',
    file: 'clear.wav', voice: 'am_fenrir',
  },
  secure: {
    line: 'COMMAND: All hostile tracks down. Airspace secure. Return to base.',
    file: 'secure.wav', voice: 'am_michael',
  },
  return: {
    line: 'VIPER 1-1: Copy, returning to base. Viper 1-1.',
    file: 'return.wav', voice: 'af_heart',
  },
  welcome: {
    line: 'COMMAND: Congratulations and welcome back!',
    file: 'welcome_back.wav', voice: 'am_michael',
  },
} as const;

export function splashLine(count: number): string {
  const clips = [RADIO_CLIPS.splash0, RADIO_CLIPS.splash1, RADIO_CLIPS.splash2, RADIO_CLIPS.splash3];
  return clips[count]?.line ?? `VIPER 1-1: Splash one. ${count} hostile${count === 1 ? '' : 's'} remaining.`;
}
