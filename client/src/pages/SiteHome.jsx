import { Button, Loading } from '../components/ui';
import { useTitle } from '../lib/hooks';
import { SITES } from '../lib/sites';
import useAuthStore from '../store/useAuthStore';
import Scene from '../three/Scene';

/** The front page of the business and partner sites. */
export default function SiteHome({ id }) {
  const site = SITES.find((one) => one.id === id);
  const { user, ready } = useAuthStore();
  useTitle(site.name);
  if (!ready) return <Loading />;
  const works = user && site.roles.includes(user.role);
  return (
    <>
      <section className="stage overflow-hidden">
        <div className="wrap grid items-center gap-8 py-10 md:grid-cols-[1.05fr_1fr] md:py-14">
          <div className="grid justify-items-start gap-5">
            <h1 className="max-w-[12ch] text-[2.9rem] leading-[1.02] sm:text-7xl">{site.title}</h1>
            <p className="max-w-[46ch] text-lg">{site.text}</p>
            <div className="flex flex-wrap gap-3 pb-1">
              {works ? <Button variant="primary" to={site.desk}>Open your desk</Button> : <><Button variant="primary" to={user ? site.join : `${site.home}/register`}>{site.joinButton}</Button>{!user && <Button to={`${site.home}/login`}>Sign in</Button>}</>}
            </div>
            <p className="text-soft">{site.joinText}</p>
          </div>
          <Scene id={site.scene} className="h-72 md:h-[28rem]" />
        </div>
      </section>
      <ul className="wrap roll grid gap-4 py-10 sm:grid-cols-3">{site.points.map(([title, text]) => <li key={title} className="block-card p-5"><h2 className="text-2xl">{title}</h2><p className="mt-1 text-soft">{text}</p></li>)}</ul>
    </>
  );
}
