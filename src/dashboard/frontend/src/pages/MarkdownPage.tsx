import privacyPolicy from '../policies/PRIVACY_POLICY.md?raw'
import termsOfService from '../policies/TERMS_OF_SERVICE.md?raw'
import { Icon } from '../components/Icon'
import { PageHeading } from '../components/PageHeading'
import { routePaths } from '../router'

type DocumentName = 'privacy-policy' | 'terms-of-service'
type Props = { document: DocumentName }

import { renderMarkdown } from '../lib/renderMarkdown'

export function MarkdownPage({ document }: Props) {
  const isPrivacyPolicy = document === 'privacy-policy'
  const title = isPrivacyPolicy ? 'Privacy Policy' : 'Terms of Service'
  const source = isPrivacyPolicy ? privacyPolicy : termsOfService

  return <div className="markdown-page">
    <PageHeading
      eyebrow="PUBLIC DOCUMENT"
      title={<>{title}<span className="heading-period">.</span></>}
      description="GuildDesk policies for using the bot and dashboard."
      action={<a className="back-button markdown-back" href={routePaths.login}><Icon name="back" size={16}/> Back to login</a>}
    />
    <article className="markdown-document">{renderMarkdown(source)}</article>
    <nav className="markdown-document-links" aria-label="Other legal document">
      <a href={isPrivacyPolicy ? routePaths.termsOfService : routePaths.privacyPolicy}>View {isPrivacyPolicy ? 'Terms of Service' : 'Privacy Policy'}</a>
    </nav>
  </div>
}
