import hudson.security.FullControlOnceLoggedInAuthorizationStrategy
import hudson.security.HudsonPrivateSecurityRealm
import jenkins.model.Jenkins
import jenkins.model.JenkinsLocationConfiguration

def env = System.getenv()
def instance = Jenkins.get()

def adminId = env['JENKINS_ADMIN_ID'] ?: 'admin'
def adminPassword = env['JENKINS_ADMIN_PASSWORD'] ?: ''

if (adminPassword) {
  def realm = new HudsonPrivateSecurityRealm(false)
  if (realm.getUser(adminId) == null) {
    realm.createAccount(adminId, adminPassword)
    println "jenkins-init: created admin user ${adminId}"
  }
  instance.setSecurityRealm(realm)

  def strategy = new FullControlOnceLoggedInAuthorizationStrategy()
  strategy.setAllowAnonymousRead(false)
  instance.setAuthorizationStrategy(strategy)
} else {
  println 'jenkins-init: JENKINS_ADMIN_PASSWORD is empty; security realm unchanged'
}

def location = JenkinsLocationConfiguration.get()
location.setUrl(env['JENKINS_URL'] ?: 'http://192.168.100.200:8081/')
location.save()

instance.save()
