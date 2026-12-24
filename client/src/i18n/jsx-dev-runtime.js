import { Fragment, jsxDEV as make } from 'react/jsx-dev-runtime';
import translate from './translate';

export { Fragment };
export const jsxDEV = (type, props, ...rest) => make(type, translate(type, props), ...rest);
