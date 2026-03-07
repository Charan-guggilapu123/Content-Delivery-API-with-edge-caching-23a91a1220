const { execSync } = require('child_process');

try {
  const output = execSync('npm test -- --no-coverage', {
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: 10 * 1024 * 1024
  });
  console.log(output);
} catch (error) {
  console.log(error .stdout);
  console.error(error.stderr);
  process.exit(error.status || 1);
}
