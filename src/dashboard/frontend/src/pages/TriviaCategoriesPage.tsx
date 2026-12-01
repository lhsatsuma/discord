import { TriviaLibraryPage } from './TriviaLibraryPage'

type Props = { token: string }

export function TriviaCategoriesPage({ token }: Props) {
  return <TriviaLibraryPage token={token} section="categories" isSuperadmin={false}/>
}
