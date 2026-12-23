/** What the picked size or extra adds. The server works it out again and has the last word. */
export const extraFor = ({ choices = [] }, choice = '') => {
  const picked = choice.split(', ');
  return choices.reduce((sum, { values, add }, i) => sum + (add?.[values.indexOf(picked[i])] || 0), 0);
};
export const linePrice = ({ product, choice }) => product.price + extraFor(product, choice);
