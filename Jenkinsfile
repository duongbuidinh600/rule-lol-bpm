// Pipeline for bpm/rule-lol-bpm/main
// Triggered by a push to main (GitHub hook if configured, SCM polling every 5 min as fallback).
pipeline {
  agent {
    kubernetes {
      label 'rule-lol-bpm-build'
      yaml readTrusted('cicd/podTemplates/kaniko.yaml')
      defaultContainer 'kaniko'
    }
  }

  triggers {
    githubPush()
    pollSCM('H/5 * * * *')
  }

  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    IMAGE_REPO = 'docker.io/lamld2510/rule-lol-bpm'
    IMAGE_TAG  = "${env.BUILD_NUMBER}"
    NAMESPACE  = 'bpm'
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
        container('kaniko') {
          sh '''
            set -eu
            /kaniko/executor \
              --dockerfile="${WORKSPACE}/Dockerfile" \
              --context="dir://${WORKSPACE}" \
              --destination="${IMAGE_REPO}:${IMAGE_TAG}" \
              --destination="${IMAGE_REPO}:latest" \
              --cache=true \
              --cache-repo="${IMAGE_REPO}-cache" \
              --verbosity=info
          '''
        }
      }
    }

    stage('Deploy') {
      steps {
        container('kubectl') {
          sh '''
            set -eu
            export KUBECONFIG=/root/.kube/kubeconfig
            sed "s|__IMAGE__|${IMAGE_REPO}:${IMAGE_TAG}|g" cicd/k8s/deployment.yaml > /tmp/rule-lol-bpm.yaml
            kubectl create namespace "${NAMESPACE}" --dry-run=client -o yaml | kubectl apply -f -
            kubectl apply --dry-run=server -f /tmp/rule-lol-bpm.yaml
            kubectl apply -f /tmp/rule-lol-bpm.yaml
            kubectl -n "${NAMESPACE}" rollout status deployment/rule-lol-bpm --timeout=180s
          '''
        }
      }
    }
  }

  post {
    success { echo "Deployed ${IMAGE_REPO}:${IMAGE_TAG}" }
    failure { echo 'Build failed.' }
  }
}
