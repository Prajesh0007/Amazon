// React calls these for every element on every page, which is why no page has to know about languages.
import { Fragment, jsx as one, jsxs as many } from 'react/jsx-runtime';
import translate from './translate';

export { Fragment };
export const jsx = (type, props, key) => one(type, translate(type, props), key);
export const jsxs = (type, props, key) => many(type, translate(type, props), key);
