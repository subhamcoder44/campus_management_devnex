import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { NoticeList } from '@/components/notices/NoticeList';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/utils/getErrorMessage';

function NoticesSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}

/**
 * Student notice board backed by shared NoticeList.
 */
export function StudentNotices() {
  const { user, session } = useAuth();
  const studentId = session?.profileId ?? 0;

  const noticesQuery = useQuery({
    queryKey: ['student', 'notices', studentId],
    queryFn: () => api.getNotices('STUDENTS'),
    enabled: studentId > 0,
    placeholderData: keepPreviousData,
  });

  if (noticesQuery.isLoading) {
    return <NoticesSkeleton />;
  }

  if (noticesQuery.isError) {
    return (
      <ErrorState
        title="Unable to load notices"
        message={getErrorMessage(noticesQuery.error)}
        onRetry={() => noticesQuery.refetch()}
      />
    );
  }

  return (
    <NoticeList
      notices={noticesQuery.data ?? []}
      userId={user?.id}
      emptyDescription="There are no active announcements for students right now."
    />
  );
}

export default StudentNotices;
