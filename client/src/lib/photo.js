/**
 * Lets the photo on a card travel to the page it opens. Only the photo that was pressed gets the
 * name, because the same item can be on a page twice and a name has to be unique.
 */
export const photoName = (id) => `photo-${id}`;
export const carryPhoto = (event, id) => {
  const photo = event.currentTarget.closest('article')?.querySelector('img');
  photo?.style.setProperty('view-transition-name', photoName(id));
  photo?.style.setProperty('view-transition-class', 'photo');
};
