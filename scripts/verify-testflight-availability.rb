# Check the exact uploaded build without modifying group assignments or export-compliance answers.
require 'openssl'
require 'base64'
require 'json'
require 'net/http'
require 'uri'
def b64(value)
  Base64.urlsafe_encode64(value, padding: false)
end
def token
  now = Time.now.to_i
  key = OpenSSL::PKey.read(ENV.fetch('APPSTORE_API_PRIVATE_KEY'))
  unsigned = [b64(JSON.generate({alg:'ES256',kid:ENV.fetch('APPSTORE_API_KEY_ID'),typ:'JWT'})),b64(JSON.generate({iss:ENV.fetch('APPSTORE_ISSUER_ID'),iat:now,exp:now+600,aud:'appstoreconnect-v1'}))].join('.')
  signature = OpenSSL::ASN1.decode(key.sign('SHA256',unsigned)).value.map{|n| n.value.to_s(2).rjust(32,"\0")}.join
  unsigned+'.'+b64(signature)
end
def get(path,params={})
  uri=URI('https://api.appstoreconnect.apple.com/v1/'+path)
  uri.query=URI.encode_www_form(params) unless params.empty?
  request=Net::HTTP::Get.new(uri)
  request['Authorization']='Bearer '+token
  response=Net::HTTP.start(uri.host,uri.port,use_ssl:true,open_timeout:15,read_timeout:30){|http|http.request(request)}
  raise "App Store Connect read failed (HTTP #{response.code})" unless response.is_a?(Net::HTTPSuccess)
  JSON.parse(response.body)
end
candidate_free=ARGV.first=='--candidate-free'
preflight=ARGV.first=='--previous-build'
abort 'Usage: --previous-build VERSION BUILD' if preflight&&ARGV.length!=3
abort 'Usage: --candidate-free VERSION BUILD' if candidate_free&&ARGV.length!=3
abort 'Unknown arguments' unless preflight||candidate_free||ARGV.empty?
version=JSON.parse(File.read('package.json')).fetch('version')
build_number=ENV['WORKSET_IOS_BUILD_NUMBER']||ENV['GITHUB_RUN_NUMBER']
version,build_number=ARGV[1],ARGV[2] if preflight||candidate_free
abort 'Missing build number' unless build_number&&build_number.match?(/\A[0-9]+\z/)
app=get('apps',{'filter[bundleId]'=>'com.workset.mobile'}).fetch('data').first
abort 'WorkSet app not found in App Store Connect' unless app
if candidate_free
  response=get('builds',{'filter[app]'=>app.fetch('id'),'filter[version]'=>build_number,'include'=>'preReleaseVersion','limit'=>'100'})
  abort 'Build inventory paginated; inspect complete inventory before upload.' if response.dig('links','next')
  included=response.fetch('included',[])
  response.fetch('data').each do |row|
    relation=row.dig('relationships','preReleaseVersion','data','id')
    release=included.find{|item|item['type']=='preReleaseVersions'&&item['id']==relation}
    abort 'Build release relationship missing; cannot verify availability.' unless release
    abort "Candidate #{version} (#{build_number}) already exists; upload held." if release.dig('attributes','version')==version&&release.dig('attributes','platform')=='IOS'
  end
  puts "No existing iOS build #{version} (#{build_number}) found. This is an availability check, not an Apple reservation."
  exit 0
end
(preflight ? 1 : 40).times do
  response=get('builds',{'filter[app]'=>app.fetch('id'),'filter[version]'=>build_number,'include'=>'preReleaseVersion,buildBetaDetail','limit'=>'100'})
  included=response.fetch('included',[])
  build=response.fetch('data').find do |item|
    relation=item.dig('relationships','preReleaseVersion','data','id')
    included.any?{|row|row['type']=='preReleaseVersions'&&row['id']==relation&&row.dig('attributes','version')==version&&row.dig('attributes','platform')=='IOS'}
  end
  if build
    processing=build.dig('attributes','processingState')
    detail_id=build.dig('relationships','buildBetaDetail','data','id')
    detail=included.find{|row|row['type']=='buildBetaDetails'&&row['id']==detail_id}
    internal=detail&.dig('attributes','internalBuildState')
    external=detail&.dig('attributes','externalBuildState')
    puts "TestFlight #{version} (#{build_number}): processing=#{processing}, internal=#{internal||'unknown'}, external=#{external||'unknown'}"
    if preflight
      # Fail closed if the prior build still needs review/compliance or the status is unknown.
      # No mutation of existing review, compliance answers, groups or testers.
      allowed_internal=%w[READY_FOR_BETA_TESTING IN_BETA_TESTING]
      allowed_external=%w[READY_FOR_BETA_SUBMISSION READY_FOR_BETA_TESTING IN_BETA_TESTING]
      abort 'Previous TestFlight build requires attention; new upload held.' unless processing=='VALID'&&allowed_internal.include?(internal)&&allowed_external.include?(external)
      puts 'Previous TestFlight build is ready for or in internal beta testing and not awaiting beta review.'
      exit 0
    end
    if processing=='VALID'&&internal=='IN_BETA_TESTING'
      puts "Confirmed TestFlight internal beta availability for #{version} (#{build_number})."
      exit 0
    end
    abort "Apple requires attention: #{processing}/#{internal}" if %w[FAILED INVALID].include?(processing)||%w[PROCESSING_EXCEPTION MISSING_EXPORT_COMPLIANCE EXPIRED].include?(internal)
  else
    abort 'Previous TestFlight build could not be verified; new upload held.' if preflight
    puts "Waiting for Apple to index #{version} (#{build_number})."
  end
  sleep 30
end
abort 'IPA uploaded, but exact build is not yet confirmed available to internal TestFlight testers. Check App Store Connect processing, compliance and existing group assignment.'
