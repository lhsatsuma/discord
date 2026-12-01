import { TriviaLibraryPage } from './TriviaLibraryPage'

type Props = { token: string; isSuperadmin: boolean }

export function GameCategoriesPage({ token, isSuperadmin }: Props) {
  return <TriviaLibraryPage token={token} section="categories" isSuperadmin={isSuperadmin}/>
}
