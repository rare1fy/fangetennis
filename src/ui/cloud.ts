import { panelHeader } from './bookArt';
import { Paint, white, yellow } from './paint';
import { dialog } from './rooms';
import type { Command, ScreenState } from './types';
import type { CloudView } from '../net/profile';

export function cloudDigit(c: CloudView, k: string) {
  if (c?.input == null || c.busy) return;
  if (k === 'Backspace' || k === '删除') c.input = c.input.slice(0, -1);
  else if (k === 'Delete' || k === '清空') c.input = '';
  else if (k === 'Enter' && c.input.length === 12) c.confirm = 'claim';
  else if (/^\d$/.test(k) && c.input.length < 12) c.input += k;
}
function stamp(time: number) {
  const d = new Date(time);
  return (
    d.getMonth() +
    1 +
    ' 月 ' +
    d.getDate() +
    ' 日 ' +
    d.getHours() +
    ':' +
    String(d.getMinutes()).padStart(2, '0')
  );
}
const warnings = {
  write: ['上传进度？', '用当前单人进度覆盖云端备份'],
  download: ['读取进度？', '覆盖当前单人进度，保留一份本机备份'],
  claim: ['切换游客身份？', '使用另一设备的排位账号和云存档'],
  restore: ['切回原账号？', '切换游客账号，保留当前单人进度'],
  undo: ['恢复旧进度？', '还原上次读取云存档前的本机进度'],
};
export function cloudScreen(p: Paint, s: ScreenState, act: Command) {
  const c = s.lan.cloud;
  if (!c) return;
  const back = () => {
    if (c.input != null) delete c.input;
    else act('lan');
  };
  panelHeader(p, c.input != null ? '连接另一台设备' : '云存档', 45, back);
  if (c.input != null) {
    p.ink('在原设备生成连接码，在这里输入', 450, 289, 40, white, 767);
    p.box(55, 373, 790, 168, '#082154', '#031530', 21);
    p.ink(c.input.padEnd(12, '–').match(/.{4}/g).join('  '), 450, 454, 70, yellow, 740);
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '清空', '0', '删除'].forEach((key, i) => {
      p.button(
        57 + (i % 3) * 267,
        620 + Math.floor(i / 3) * 172,
        248,
        143,
        key,
        () => cloudDigit(c, key),
        key.length === 1 ? 'blue' : 'dark',
        61,
      );
    });
    p.button(
      59,
      1356,
      777,
      138,
      '连接账号',
      () => cloudDigit(c, 'Enter'),
      c.input.length === 12 ? 'gold' : 'dark',
      58,
    );
  } else {
    p.box(46, 219, 808, 348, '#102f6a', '#041734', 28);
    p.ink(c.uid ? '游客  #' + c.uid.slice(0, 8).toUpperCase() : '个人备份', 450, 287, 48, white, 739);
    p.ink(
      '本机 ' + s.rank10() + ' 分     云端 ' + (c.score ? c.score + ' 分' : '—'),
      450,
      376,
      41,
      yellow,
      724,
    );
    p.ink(c.message, 450, 453, 35, white, 737);
    p.ink(c.at ? '上次上传  ' + stamp(c.at) : '单打、巡回赛、收藏与外观', 450, 515, 30, '#9ce4ff', 721);
    const ask = (action: string) => {
      if ((c.uid || action === 'undo' || action === 'restore') && !c.busy) c.confirm = action;
    };
    p.button(55, 621, 381, 130, '上传进度', () => ask('write'), c.uid ? 'gold' : 'dark', 48);
    p.button(
      461,
      621,
      381,
      130,
      '读取进度',
      () => {
        if (c.score) ask('download');
      },
      c.score ? 'lime' : 'dark',
      48,
    );
    p.button(55, 791, 381, 102, '刷新云端', () => act('cloud'), 'blue', 39);
    p.button(461, 791, 381, 102, '恢复本机备份', () => ask('undo'), 'blue', 39);
    p.ink('跨设备连接', 450, 991, 48, yellow);
    p.ink(
      c.code ? c.code.match(/.{4}/g).join('  ') : '连接码等同账号权限，请勿告诉他人',
      450,
      1088,
      c.code ? 61 : 36,
      white,
      786,
    );
    p.button(
      55,
      1178,
      381,
      118,
      '生成连接码',
      () => {
        if (c.uid) act('profile', 'pair');
      },
      c.uid ? 'blue' : 'dark',
      43,
    );
    p.button(
      461,
      1178,
      381,
      118,
      '输入连接码',
      () => {
        if (!c.busy) c.input = '';
      },
      'blue',
      43,
    );
    p.button(151, 1351, 598, 101, '切回上一个游客账号', () => ask('restore'), 'dark', 39);
    p.ink('单人进度需手动备份，排位战绩自动记录', 450, 1526, 32, '#a3e3ff', 768);
  }
  if (c.confirm) {
    const [title, description] = warnings[c.confirm];
    dialog(
      p,
      title,
      description,
      45,
      '确认',
      () => {
        const action = c.confirm;
        delete c.confirm;
        if (action === 'claim') act('claim', c.input);
        else act('profile', action);
      },
      () => {
        delete c.confirm;
      },
    );
  }
}
