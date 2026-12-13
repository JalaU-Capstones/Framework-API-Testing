function getTestArguments(argumentsList) {
  if (argumentsList.length === 0) return [];
  const result = [];
  const seen = new Set();
  for (let index = 0; index < argumentsList.length; index += 1) {
    const flag = argumentsList[index];
    if (flag.startsWith('--testNamePattern=')) {
      if (seen.has('--testNamePattern') || !flag.split('=').slice(1).join('='))
        return null;
      seen.add('--testNamePattern');
      result.push(flag);
      continue;
    }
    if (!['--testNamePattern', '--delay-ms'].includes(flag) || seen.has(flag))
      return null;
    seen.add(flag);
    const value = argumentsList[++index];
    if (value === undefined || value === '') return null;
    if (
      flag === '--delay-ms' &&
      (!/^\d+$/.test(value) || Number(value) > 60000)
    )
      return null;
    result.push(flag, value);
  }
  return result;
}

module.exports = { getTestArguments };
