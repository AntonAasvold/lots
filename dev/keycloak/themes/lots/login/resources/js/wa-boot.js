import { registerIconLibrary } from '../webawesome/components/icon/library.js';
registerIconLibrary('default', {
  resolver: (name, _family, variant) => {
    const folder = variant === 'regular' ? 'regular' : 'solid';
    return new URL('../icons/' + folder + '/' + name + '.svg', import.meta.url).href;
  },
  mutator: (svg) => svg.setAttribute('fill', 'currentColor'),
});
await Promise.all([
  import('../webawesome/components/input/input.js'),
  import('../webawesome/components/button/button.js'),
  import('../webawesome/components/checkbox/checkbox.js'),
  import('../webawesome/components/callout/callout.js'),
  import('../webawesome/components/icon/icon.js'),
]);
