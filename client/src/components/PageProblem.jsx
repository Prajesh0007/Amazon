import { Button, Empty } from './ui';

/** If one page breaks or cannot be downloaded, the menu stays and there is a way forward. */
export default function PageProblem() {
  return (
    <div className="wrap py-10">
      <Empty title="This page did not load" action={<Button variant="primary" onClick={() => window.location.reload()}>Load it again</Button>}>
        The connection may have dropped, or the site was updated while you had it open.
      </Empty>
    </div>
  );
}
