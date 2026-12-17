// Pipeline for bpm/rule-lol-bpm/main
// Runs on the permanent agent jenkins-slave-1.
// Triggered on push to main by .github/workflows/trigger-jenkins.yml via the GitHub plugin endpoint (no polling).
pipeline {
  agent { label 'jenkins-slave-1' }

  triggers {
    githubPush()
  }

  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    // Used by /opt/jenkins-agent/build-kaniko.sh on the agent
    DOCKER_REGISTRY = 'docker.io'
    IMAGE_NAME      = 'lamld2510/rule-lol-bpm'
    CACHE_REPO      = 'lamld2510/rule-lol-bpm-cache'
    IMAGE_TAG       = "${env.BUILD_NUMBER}"
    NAMESPACE       = 'bpm'
    KUBECONFIG      = '/opt/jenkins-agent/kubeconfig'
  }

  stages {
    stage('Validate') {
      steps {
        sh '''
          set -eu
          test -f site-bxh-lol/dist/index.html
          test -f Dockerfile
        '''
      }
    }

    stage('Build & Push Image with Kaniko') {
      steps {
        sh '/opt/jenkins-agent/build-kaniko.sh'
      }
    }

    stage('Deploy') {
      steps {
        sh '''
          set -eu
          sed "s|__IMAGE__|${DOCKER_REGISTRY}/${IMAGE_NAME}:${IMAGE_TAG}|g" cicd/k8s/deployment.yaml > rule-lol-bpm.rendered.yaml
          kubectl apply --dry-run=server -f rule-lol-bpm.rendered.yaml
          kubectl apply -f rule-lol-bpm.rendered.yaml
          kubectl -n "${NAMESPACE}" rollout status deployment/rule-lol-bpm --timeout=180s
        '''
      }
    }
  }

  post {
    success { echo "Deployed ${env.DOCKER_REGISTRY}/${env.IMAGE_NAME}:${env.IMAGE_TAG}" }
    failure { echo 'Build failed.' }
    cleanup { sh 'rm -f rule-lol-bpm.rendered.yaml' }
  }
}
