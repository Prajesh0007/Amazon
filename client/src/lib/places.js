/** Well-known places, so a ride can be booked without typing an address or sharing a location. */
export const PLACES = [
  ['Airport, Terminal 2', 19.0974, 72.8745],
  ['Bandra station', 19.0544, 72.8406],
  ['Bandra Kurla Complex', 19.0653, 72.8687],
  ['Chhatrapati Shivaji Terminus', 18.9398, 72.8355],
  ['Dadar station', 19.0186, 72.8436],
  ['Gateway of India', 18.922, 72.8347],
  ['Juhu beach', 19.0988, 72.8267],
  ['Marine Drive', 18.9438, 72.8231],
  ['Andheri station', 19.1197, 72.8464],
  ['Powai lake', 19.1273, 72.9048],
  ['Worli sea face', 19.0096, 72.8153],
  ['Vashi, Navi Mumbai', 19.0771, 72.9986],
  ['Thane station', 19.186, 72.9759],
  ['Borivali station', 19.2291, 72.8573],
].map(([address, lat, lng]) => ({ address, lat, lng }));
