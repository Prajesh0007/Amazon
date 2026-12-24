/** What the picked size or extra adds. The server works it out again and has the last word. */
export const extraFor = ({ choices = [] }, choice = '') => {
  const picked = choice.split(', ');
  return choices.reduce((sum, { values, add }, i) => sum + (add?.[values.indexOf(picked[i])] || 0), 0);
};
export const linePrice = ({ product, choice }) => product.price + extraFor(product, choice);

/** How many are left of this product, or of this exact choice when each is counted apart. */
export const stockOf = ({ stock, variants }, choice = '') => (variants ? variants.find((v) => v.choice === choice)?.stock || 0 : stock);

/** Every way to combine the choices, written as orders write them: "M, Navy". */
export const combine = (choices) => choices.reduce((all, { values }) => all.flatMap((start) => values.map((value) => (start ? `${start}, ${value}` : value))), ['']);

/** Fruit and vegetables are 1 kg unless someone picks another weight, so they can be added from a card. */
export const usualChoice = ({ serviceType, choices }, choice) => choice || (serviceType === 'Grocery' && choices?.length ? choices.map(({ values }) => values[0]).join(', ') : '');
