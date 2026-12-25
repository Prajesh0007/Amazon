import { useParams } from 'react-router-dom';
import { awayText } from '../lib/distance';
import RideMap from '../components/RideMap';
import { Empty, Loading, PageHead, Status } from '../components/ui';
import { dayAndTime, plural } from '../lib/format';
import { useApi, useInterval, useTitle } from '../lib/hooks';

/** What family sees when someone shares a ride. No account needed. */
export default function Trip() {
  useTitle('Follow a trip');
  const { code } = useParams();
  const { data, error, reload } = useApi(`/bookings/trip/${code}`);
  useInterval(reload, error ? null : 5000);
  if (error) return <div className="wrap py-10"><Empty title="Nothing to follow">{error}</Empty></div>;
  if (!data) return <Loading />;
  return (
    <div data-hue="Ride" className="wrap max-w-5xl py-8">
      <PageHead title={`${data.passenger}'s trip`}>{data.rentHours ? `From ${data.pickup.address}, for ${plural(data.rentHours, 'hour')}` : `From ${data.pickup.address} to ${data.drop.address}`}</PageHead>
      <div className="block-card mb-5 p-5">
        <Status value={data.status} />
        <p className="mt-2">{data.vehicle} with {data.captain}.</p>
        <p className="text-soft">{data.captainAt ? `The dot is the captain, seen ${dayAndTime(data.captainAt.at)}. ${awayText(data.captainAt, data.status === 'Arriving' ? data.pickup : data.rentHours ? null : data.drop) || ''}` : 'The captain is not sharing where they are.'}</p>
      </div>
      <div className="block-card h-96 overflow-hidden"><RideMap pickup={data.pickup} drop={data.rentHours ? null : data.drop} stops={data.stops} car={data.captainAt} /></div>
    </div>
  );
}
