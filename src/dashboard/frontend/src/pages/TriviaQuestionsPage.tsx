import { TriviaLibraryPage } from './TriviaLibraryPage'

type Props = { token: string; isSuperadmin: boolean }

export function TriviaQuestionsPage({ token, isSuperadmin }: Props) {
  return <TriviaLibraryPage token={token} section="questions" isSuperadmin={isSuperadmin}/>
}
