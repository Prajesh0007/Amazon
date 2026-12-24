import { tr, trChildren } from './index';

const SPOKEN = ['placeholder', 'aria-label', 'alt', 'title'];
const ON_PARTS = ['aria-label']; // The rest may mean something else to one of our own components.
/** What an element is given, with its words in the chosen language. */
export default function translate(type, props) {
  const children = trChildren(props.children);
  const words = (typeof type === 'string' ? SPOKEN : ON_PARTS).filter((name) => typeof props[name] === 'string' && tr(props[name]) !== props[name]);
  if (children === props.children && !words.length) return props;
  const next = { ...props, children };
  words.forEach((name) => { next[name] = tr(props[name]); });
  // A choice without a value sends its text, which has to stay as it was.
  if (type === 'option' && props.value === undefined) next.value = [props.children].flat().join('');
  return next;
}
