// Lead. Any address the app does not know, and a company, run or template that does not exist.
import { ButtonLink, PageHead, usePageTitle } from '../components/ui';

export default function NotFoundPage() {
  usePageTitle('Not found');
  return (
    <>
      <PageHead label="Not found" title="There is no page here" intro="The address may be mistyped, or what it pointed to is not in this demo build." />
      <div className="button-row">
        <ButtonLink to="/companies" variant="primary">
          Go to Companies
        </ButtonLink>
      </div>
    </>
  );
}
