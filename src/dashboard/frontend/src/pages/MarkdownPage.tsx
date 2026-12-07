/*
 * Copyright (c) 2025 Luis Satsuma
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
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
