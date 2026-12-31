export const replies = { yes: '支持', no: '不支持', unsure: '不确定' };

export function offer(ask, prompt, options) {
  for (const [option, statement] of Object.entries(options)) {
    const vote = ask({ ...prompt, option, key: prompt.key + '/' + option, statement });
    if (!vote) return null;
    if (vote === 'yes') return option;
    if (vote === 'unsure') return 'unsure';
  }
  return 'none';
}
