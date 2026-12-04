import { useSearchParams } from 'react-router-dom';
import { useCoachUnlocked } from '../../hooks/useCoachUnlocked';
import { useProUnlocked } from '../../hooks/useProUnlocked';
import { useStudentEditionUnlocked } from '../../hooks/useStudentEditionUnlocked';
import { useWhiteUnlocked } from '../../hooks/useWhiteUnlocked';
import { studentDemoMode } from '../../lib/studentEdition';
import { TechniqueTreePage } from '../TechniqueTree';

/**
 * Student Edition door to the Technique Tree. Same page and same trees on this device as the
 * instructor's tree. The public demo and ?sample=1 show the fictional example and save nothing.
 */
export function StudentTreePage() {
  const [params] = useSearchParams();
  const owner = {
    pro: useProUnlocked(),
    coach: useCoachUnlocked(),
    white: useWhiteUnlocked(),
    student: useStudentEditionUnlocked(),
  };
  const sample = params.get('sample') === '1' || studentDemoMode(params, owner);
  return <TechniqueTreePage mode="student" sample={sample} />;
}
