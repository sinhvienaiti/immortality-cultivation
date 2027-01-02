/** Words of the Everyday lessons that the shared vocabulary does not have: word | IPA | meaning. */
import type { VocabularyEntry } from "../../kit/vocab/types";

const LIST = `
rollback|ˈroʊlbæk|quay lui, trả về bản trước
retry|ˌriːˈtraɪ|thử lại
timeout|ˈtaɪmaʊt|hết thời gian chờ
postcondition|ˌpoʊstkənˈdɪʃn|điều kiện phải đúng sau khi chạy
precondition|ˌpriːkənˈdɪʃn|điều kiện phải có trước khi chạy
admin|ˈædmɪn|quản trị; người quản trị
lifecycle|ˈlaɪfsaɪkl|vòng đời
cron|krɑːn|bộ chạy việc theo lịch
runbook|ˈrʌnbʊk|sổ tay vận hành
timestamp|ˈtaɪmstæmp|mốc thời gian
config|kənˈfɪɡ|cấu hình
concurrency|kənˈkɜːrənsi|sự chạy đồng thời
plugin|ˈplʌɡɪn|phần bổ trợ
runtime|ˈrʌntaɪm|lúc chạy; môi trường chạy
idempotency|ˌaɪdemˈpoʊtənsi|tính lặp lại không đổi kết quả
idempotent|ˌaɪdemˈpoʊtənt|lặp lại không đổi kết quả
rollout|ˈroʊlaʊt|đợt triển khai
metadata|ˈmetədeɪtə|siêu dữ liệu
backend|ˈbækend|phần máy chủ
frontend|ˈfrʌntend|phần giao diện
headroom|ˈhedruːm|khoảng dư, phần dự trữ
reindex|riːˈɪndeks|lập lại chỉ mục
indexer|ˈɪndeksər|bộ lập chỉ mục
credential|krəˈdenʃl|thông tin đăng nhập
tradeoff|ˈtreɪdɔːf|sự đánh đổi
diff|dɪf|phần khác nhau
failover|ˈfeɪloʊvər|chuyển sang máy dự phòng
backfill|ˈbækfɪl|điền bù dữ liệu cũ
fallback|ˈfɔːlbæk|phương án dự phòng
anti-pattern|ˈænti ˌpætərn|cách làm nên tránh
checksum|ˈtʃeksʌm|mã kiểm tra toàn vẹn
pagination|ˌpædʒɪˈneɪʃn|sự phân trang
reproducibility|ˌriːprəduːsəˈbɪləti|khả năng lặp lại kết quả
resolver|rɪˈzɑːlvər|bộ phân giải
balancer|ˈbælənsər|bộ cân bằng
autoscaling|ˈɔːtoʊˌskeɪlɪŋ|tự co giãn theo tải
invalidation|ɪnˌvælɪˈdeɪʃn|sự làm mất hiệu lực
observability|əbˌzɜːrvəˈbɪləti|khả năng quan sát hệ thống
cardinality|ˌkɑːrdɪˈnæləti|số giá trị khác nhau
filesystem|ˈfaɪlˌsɪstəm|hệ thống tệp
hostname|ˈhoʊstneɪm|tên máy chủ
tablespace|ˈteɪblspeɪs|vùng chứa bảng
webhook|ˈwebhʊk|địa chỉ nhận thông báo tự động
hotfix|ˈhɑːtfɪks|bản vá gấp
redact|rɪˈdækt|che phần nhạy cảm
parallelism|ˈpærəlelɪzəm|sự chạy song song
timezone|ˈtaɪmzoʊn|múi giờ
backoff|ˈbækɔːf|giãn dần thời gian thử lại
refactor|ˌriːˈfæktər|sắp xếp lại mã, không đổi chức năng
inline|ˈɪnlaɪn|nằm ngay trong dòng
dataset|ˈdeɪtəset|tập dữ liệu
criteria|kraɪˈtɪriə|các tiêu chí
changelog|ˈtʃeɪndʒlɔːɡ|nhật ký thay đổi
optimizer|ˈɑːptɪmaɪzər|bộ tối ưu
nonce|nɑːns|mã chỉ dùng một lần
histogram|ˈhɪstəɡræm|biểu đồ tần suất
middleware|ˈmɪdlwer|phần mềm trung gian
namespace|ˈneɪmspeɪs|không gian tên
workflow|ˈwɜːrkfloʊ|luồng công việc
workload|ˈwɜːrkloʊd|khối lượng việc
checkout|ˈtʃekaʊt|bước thanh toán
payload|ˈpeɪloʊd|phần dữ liệu được gửi
endpoint|ˈendpɔɪnt|điểm nhận yêu cầu
snapshot|ˈsnæpʃɑːt|bản chụp tại một thời điểm
deadlock|ˈdedlɑːk|khóa chéo, chờ nhau mãi
throughput|ˈθruːpʊt|lượng xử lý mỗi giây
latency|ˈleɪtnsi|độ trễ
bottleneck|ˈbɑːtlnek|điểm nghẽn
of|əv|của
and|ænd|và
or|ɔːr|hoặc
as|æz|như; với tư cách
per|pɜːr|mỗi
versus|ˈvɜːrsəs|so với
many|ˈmeni|nhiều
one|wʌn|một
`;

export const TECH: ReadonlyMap<string, VocabularyEntry> = new Map(LIST.trim().split("\n").map((line) => {
  const [en = "", ipa = "", vi = ""] = line.split("|");
  return [en, { id: "tech-" + en, en, vi, ipa: "/" + ipa + "/" }];
}));
