import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';

/**
 * A requirement that could not be loaded; the toast says why. With `onRetry` the load failed on the way (no answer,
 * a server error) and may succeed again; without it the server said the requirement cannot be had (deleted, a
 * wrong link or no access).
 */
const RequirementNotFound = ({ listPath, onRetry }) => {
  const navigate = useNavigate();
  const back = <Button key="back" type={onRetry ? 'default' : 'primary'} onClick={() => navigate(listPath)}>Back to list</Button>;
  return (
    <Result
      status="warning"
      title="This requirement could not be loaded"
      subTitle={onRetry ? 'The server could not be reached or did not answer. Try again.' : 'It may have been deleted, or the link is wrong.'}
      extra={onRetry ? [<Button key="retry" type="primary" onClick={onRetry}>Retry</Button>, back] : back}
    />
  );
};

export default RequirementNotFound;
